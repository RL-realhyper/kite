#include "chrome/browser/kite/helper_process.h"

#include <array>
#include <cstdint>
#include <optional>
#include <utility>

#include "base/base_paths.h"
#include "base/command_line.h"
#include "base/containers/span.h"
#include "base/files/file_path.h"
#include "base/files/file_util.h"
#include "base/functional/bind.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/location.h"
#include "base/path_service.h"
#include "base/process/launch.h"
#include "base/process/process.h"
#include "base/strings/string_view_util.h"
#include "base/task/bind_post_task.h"
#include "base/task/single_thread_task_runner.h"
#include "base/task/single_thread_task_runner_thread_mode.h"
#include "base/task/thread_pool.h"
#include "base/time/time.h"
#include "build/build_config.h"

#if BUILDFLAG(IS_WIN)
#include <windows.h>

#include "base/win/scoped_handle.h"
#else
#include <unistd.h>

#include "base/files/scoped_file.h"
#endif

#if BUILDFLAG(IS_ANDROID)
#include <dlfcn.h>
#include <sys/wait.h>

#include "base/posix/eintr_wrapper.h"
#include "base/strings/strcat.h"
#include "base/strings/string_util.h"
#include "base/threading/platform_thread.h"
#endif

#if BUILDFLAG(IS_MAC)
#include "base/apple/bundle_locations.h"
#endif

namespace kite {

struct HelperProcess::Launched {
  base::Process process;
  base::File input;
  base::File output;
};

namespace {

constexpr size_t kReadSize = 16 * 1024;
constexpr size_t kMaxLine = 64 * 1024 * 1024;
constexpr base::TimeDelta kTimeToEnd = base::Seconds(5);

#if BUILDFLAG(IS_ANDROID)
base::CommandLine HelperCommand(const std::string& name) {
  Dl_info library = {};
  dladdr(reinterpret_cast<const void*>(&HelperCommand), &library);
  std::string short_name;
  base::RemoveChars(name, "-", &short_name);
  base::CommandLine command(base::FilePath("/system/bin/linker64"));
  command.AppendArgPath(
      base::FilePath(library.dli_fname ? library.dli_fname : "")
          .DirName()
          .Append(base::StrCat({"lib", short_name, ".so"})));
  return command;
}
#else
base::CommandLine HelperCommand(const std::string& name) {
#if BUILDFLAG(IS_MAC)
  return base::CommandLine(
      base::apple::FrameworkBundlePath().Append("Helpers").Append(name));
#else
  base::FilePath folder;
  base::PathService::Get(base::DIR_MODULE, &folder);
#if BUILDFLAG(IS_WIN)
  return base::CommandLine(folder.AppendASCII(name + ".exe"));
#else
  return base::CommandLine(folder.Append(name));
#endif
#endif
}
#endif

#if BUILDFLAG(IS_WIN)
bool MakePipe(base::win::ScopedHandle* theirs,
              base::win::ScopedHandle* ours,
              bool they_read) {
  SECURITY_ATTRIBUTES inherit = {sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
  HANDLE read = nullptr;
  HANDLE write = nullptr;
  if (!::CreatePipe(&read, &write, &inherit, 0)) {
    return false;
  }
  theirs->Set(they_read ? read : write);
  ours->Set(they_read ? write : read);
  return ::SetHandleInformation(ours->get(), HANDLE_FLAG_INHERIT, 0);
}
#endif

std::unique_ptr<HelperProcess::Launched> Launch(const std::string& name) {
  auto launched = std::make_unique<HelperProcess::Launched>();
  base::LaunchOptions options;
#if BUILDFLAG(IS_WIN)
  base::win::ScopedHandle their_input, our_input, their_output, our_output;
  SECURITY_ATTRIBUTES inherit = {sizeof(SECURITY_ATTRIBUTES), nullptr, TRUE};
  base::win::ScopedHandle nothing(::CreateFileW(
      L"NUL", GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &inherit,
      OPEN_EXISTING, 0, nullptr));
  if (!nothing.is_valid() || !MakePipe(&their_input, &our_input, true) ||
      !MakePipe(&their_output, &our_output, false)) {
    return launched;
  }
  options.start_hidden = true;
  options.stdin_handle = their_input.get();
  options.stdout_handle = their_output.get();
  options.stderr_handle = nothing.get();
  options.handles_to_inherit = {their_input.get(), their_output.get(),
                                nothing.get()};
  launched->input = base::File(std::move(our_input));
  launched->output = base::File(std::move(our_output));
#else
  base::ScopedFD their_input, our_input, their_output, our_output;
  if (!base::CreatePipe(&their_input, &our_input) ||
      !base::CreatePipe(&our_output, &their_output)) {
    return launched;
  }
  options.fds_to_remap.emplace_back(their_input.get(), STDIN_FILENO);
  options.fds_to_remap.emplace_back(their_output.get(), STDOUT_FILENO);
  launched->input = base::File(std::move(our_input));
  launched->output = base::File(std::move(our_output));
#endif
  launched->process = base::LaunchProcess(HelperCommand(name), options);
  return launched;
}

#if BUILDFLAG(IS_ANDROID)
bool HasEnded(const base::Process& process) {
  const base::TimeTicks latest = base::TimeTicks::Now() + kTimeToEnd;
  while (HANDLE_EINTR(waitpid(process.Pid(), nullptr, WNOHANG)) == 0) {
    if (base::TimeTicks::Now() >= latest) {
      return false;
    }
    base::PlatformThread::Sleep(base::Milliseconds(50));
  }
  return true;
}
#else
bool HasEnded(const base::Process& process) {
  return process.WaitForExitWithTimeout(kTimeToEnd, nullptr);
}
#endif

void ReadLines(base::File output,
               base::Process process,
               base::RepeatingCallback<void(const std::string&)> on_line,
               base::OnceClosure on_end) {
  std::array<uint8_t, kReadSize> buffer;
  std::string pending;
  while (pending.size() < kMaxLine) {
    const std::optional<size_t> size =
        output.ReadAtCurrentPosNoBestEffort(buffer);
    if (!size || *size == 0) {
      break;
    }
    pending.append(base::as_string_view(base::span(buffer).first(*size)));
    size_t start = 0;
    for (size_t end = pending.find('\n'); end != std::string::npos;
         end = pending.find('\n', start)) {
      on_line.Run(pending.substr(start, end - start));
      start = end + 1;
    }
    pending.erase(0, start);
  }
  output.Close();
  if (!HasEnded(process)) {
    process.Terminate(0, false);
  }
  std::move(on_end).Run();
}

}  // namespace

HelperProcess::HelperProcess(const std::string& name,
                             EventCallback on_event,
                             base::OnceClosure on_exit)
    : on_event_(std::move(on_event)),
      on_exit_(std::move(on_exit)),
      writer_(base::ThreadPool::CreateSequencedTaskRunner(
          {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
           base::TaskShutdownBehavior::CONTINUE_ON_SHUTDOWN})),
      input_(nullptr, base::OnTaskRunnerDeleter(writer_)) {
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE,
      {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
       base::TaskShutdownBehavior::SKIP_ON_SHUTDOWN},
      base::BindOnce(&Launch, name),
      base::BindOnce(&HelperProcess::OnLaunched, weak_factory_.GetWeakPtr()));
}

HelperProcess::~HelperProcess() = default;

void HelperProcess::OnLaunched(std::unique_ptr<Launched> launched) {
  if (!launched->process.IsValid()) {
    OnEnd();
    return;
  }
  input_.reset(new base::File(std::move(launched->input)));
  auto reader = base::ThreadPool::CreateSingleThreadTaskRunner(
      {base::MayBlock(), base::TaskPriority::USER_VISIBLE,
       base::TaskShutdownBehavior::CONTINUE_ON_SHUTDOWN},
      base::SingleThreadTaskRunnerThreadMode::DEDICATED);
  reader->PostTask(
      FROM_HERE,
      base::BindOnce(&ReadLines, std::move(launched->output),
                     std::move(launched->process),
                     base::BindPostTaskToCurrentDefault(
                         base::BindRepeating(&HelperProcess::OnLine,
                                             weak_factory_.GetWeakPtr())),
                     base::BindPostTaskToCurrentDefault(
                         base::BindOnce(&HelperProcess::OnEnd,
                                        weak_factory_.GetWeakPtr()))));
  ready_ = true;
  for (std::string& line : waiting_) {
    Write(std::move(line));
  }
  waiting_.clear();
}

void HelperProcess::Ask(const std::string& command,
                        base::DictValue details,
                        Reply reply) {
  const int id = ++last_id_;
  details.Set("id", id);
  details.Set("command", command);
  std::optional<std::string> line = base::WriteJson(details);
  if (!line) {
    std::move(reply).Run(kHelperProblem, base::Value());
    return;
  }
  replies_[id] = std::move(reply);
  line->push_back('\n');
  if (ready_) {
    Write(*std::move(line));
  } else {
    waiting_.push_back(*std::move(line));
  }
}

void HelperProcess::Write(std::string line) {
  writer_->PostTask(FROM_HERE, base::BindOnce(
                                   [](base::File* input, std::string text) {
                                     input->WriteAtCurrentPosAndCheck(
                                         base::as_byte_span(text));
                                   },
                                   base::Unretained(input_.get()),
                                   std::move(line)));
}

void HelperProcess::OnLine(const std::string& line) {
  std::optional<base::DictValue> message =
      base::JSONReader::ReadDict(line, base::JSON_PARSE_RFC);
  if (!message) {
    return;
  }
  auto found = replies_.find(message->FindInt("id").value_or(0));
  if (found == replies_.end()) {
    on_event_.Run(*std::move(message));
    return;
  }
  Reply reply = std::move(found->second);
  replies_.erase(found);
  const std::string* problem = message->FindString("problem");
  base::Value* result = message->Find("result");
  std::move(reply).Run(problem ? *problem : std::string(),
                       result ? std::move(*result) : base::Value());
}

void HelperProcess::OnEnd() {
  base::WeakPtr<HelperProcess> alive = weak_factory_.GetWeakPtr();
  std::map<int, Reply> replies = std::exchange(replies_, {});
  for (auto& [id, reply] : replies) {
    std::move(reply).Run(kHelperProblem, base::Value());
  }
  if (alive && on_exit_) {
    std::move(on_exit_).Run();
  }
}

}  // namespace kite

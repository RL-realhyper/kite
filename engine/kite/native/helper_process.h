#ifndef CHROME_BROWSER_KITE_HELPER_PROCESS_H_
#define CHROME_BROWSER_KITE_HELPER_PROCESS_H_

#include <map>
#include <memory>
#include <string>
#include <vector>

#include "base/files/file.h"
#include "base/functional/callback.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/task/sequenced_task_runner.h"
#include "base/values.h"

namespace kite {

inline constexpr char kHelperProblem[] = "helper_problem";

class HelperProcess {
 public:
  using Reply =
      base::OnceCallback<void(const std::string& problem, base::Value result)>;
  using EventCallback = base::RepeatingCallback<void(base::DictValue)>;

  HelperProcess(const std::string& name,
                EventCallback on_event,
                base::OnceClosure on_exit);

  HelperProcess(const HelperProcess&) = delete;
  HelperProcess& operator=(const HelperProcess&) = delete;

  ~HelperProcess();

  void Ask(const std::string& command, base::DictValue details, Reply reply);
  bool IsWaiting() const { return !replies_.empty(); }

  struct Launched;

 private:
  void OnLaunched(std::unique_ptr<Launched> launched);
  void OnLine(const std::string& line);
  void OnEnd();
  void Write(std::string line);

  EventCallback on_event_;
  base::OnceClosure on_exit_;
  std::map<int, Reply> replies_;
  int last_id_ = 0;
  bool ready_ = false;
  std::vector<std::string> waiting_;
  scoped_refptr<base::SequencedTaskRunner> writer_;
  std::unique_ptr<base::File, base::OnTaskRunnerDeleter> input_;
  base::WeakPtrFactory<HelperProcess> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_HELPER_PROCESS_H_

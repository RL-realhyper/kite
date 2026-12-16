#ifndef CHROME_BROWSER_KITE_VPN_HELPER_PROCESS_H_
#define CHROME_BROWSER_KITE_VPN_HELPER_PROCESS_H_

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

class VpnHelperProcess {
 public:
  using MessageCallback = base::RepeatingCallback<void(base::DictValue)>;

  VpnHelperProcess(MessageCallback on_message, base::OnceClosure on_exit);

  VpnHelperProcess(const VpnHelperProcess&) = delete;
  VpnHelperProcess& operator=(const VpnHelperProcess&) = delete;

  ~VpnHelperProcess();

  void Send(const base::DictValue& message);

  struct Launched;

 private:
  void OnLaunched(std::unique_ptr<Launched> launched);
  void OnLine(const std::string& line);
  void OnEnd();
  void Write(std::string line);

  MessageCallback on_message_;
  base::OnceClosure on_exit_;
  bool ready_ = false;
  std::vector<std::string> waiting_;
  scoped_refptr<base::SequencedTaskRunner> writer_;
  std::unique_ptr<base::File, base::OnTaskRunnerDeleter> input_;
  base::WeakPtrFactory<VpnHelperProcess> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_VPN_HELPER_PROCESS_H_

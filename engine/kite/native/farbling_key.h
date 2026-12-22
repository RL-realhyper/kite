#ifndef CHROME_BROWSER_KITE_FARBLING_KEY_H_
#define CHROME_BROWSER_KITE_FARBLING_KEY_H_

class Profile;

namespace base {
class CommandLine;
}

namespace kite {

inline constexpr char kFarblingPrefName[] = "kite.fingerprinting_protection";
inline constexpr char kFarblingOffPrefName[] = "kite.fingerprinting_off_sites";

void AddFarblingSwitches(Profile* profile, base::CommandLine* command_line);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_FARBLING_KEY_H_

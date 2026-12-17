#ifndef CHROME_BROWSER_IMPORTER_KITE_BROWSER_PROFILES_H_
#define CHROME_BROWSER_IMPORTER_KITE_BROWSER_PROFILES_H_

#include <vector>

#include "components/user_data_importer/common/importer_data_types.h"

namespace kite {

void DetectChromiumBrowsers(
    std::vector<user_data_importer::SourceProfile>* profiles);

}  // namespace kite

#endif  // CHROME_BROWSER_IMPORTER_KITE_BROWSER_PROFILES_H_

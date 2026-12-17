#ifndef CHROME_UTILITY_IMPORTER_KITE_CHROMIUM_IMPORTER_H_
#define CHROME_UTILITY_IMPORTER_KITE_CHROMIUM_IMPORTER_H_

#include <stdint.h>

#include <string>
#include <vector>

#include "base/files/file_path.h"
#include "base/files/scoped_temp_dir.h"
#include "chrome/utility/importer/importer.h"
#include "components/user_data_importer/common/imported_bookmark_entry.h"

class KiteChromiumImporter : public Importer {
 public:
  KiteChromiumImporter();

  KiteChromiumImporter(const KiteChromiumImporter&) = delete;
  KiteChromiumImporter& operator=(const KiteChromiumImporter&) = delete;

  void StartImport(const user_data_importer::SourceProfile& source_profile,
                   uint16_t items,
                   ImporterBridge* bridge) override;

 private:
  ~KiteChromiumImporter() override;

  void ImportHistory();
  void ImportBookmarks();
  void ImportSearchEngines();
  void ImportIcons(
      const std::vector<user_data_importer::ImportedBookmarkEntry>& bookmarks);
  base::FilePath CopyDatabase(const std::string& name);

  base::FilePath source_path_;
  std::u16string browser_name_;
  base::ScopedTempDir copies_;
};

#endif  // CHROME_UTILITY_IMPORTER_KITE_CHROMIUM_IMPORTER_H_

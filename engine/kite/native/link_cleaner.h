#ifndef CHROME_BROWSER_KITE_LINK_CLEANER_H_
#define CHROME_BROWSER_KITE_LINK_CLEANER_H_

#include <memory>

#include "third_party/blink/public/common/loader/url_loader_throttle.h"
#include "url/gurl.h"

class Profile;

namespace kite {

inline constexpr char kCleanLinksPrefName[] = "kite.clean_links";

GURL CleanLink(const GURL& url);
GURL CleanLinkFor(Profile* profile, const GURL& url);

class LinkCleaner : public blink::URLLoaderThrottle {
 public:
  explicit LinkCleaner(const GURL& clean_url);

  LinkCleaner(const LinkCleaner&) = delete;
  LinkCleaner& operator=(const LinkCleaner&) = delete;

  ~LinkCleaner() override;

  static std::unique_ptr<LinkCleaner> MaybeCreate(
      Profile* profile,
      const network::ResourceRequest& request);

  void WillStartRequest(network::ResourceRequest* request,
                        bool* defer) override;

 private:
  const GURL clean_url_;
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_LINK_CLEANER_H_

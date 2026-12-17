#ifndef CHROME_RENDERER_KITE_PAGE_RULES_H_
#define CHROME_RENDERER_KITE_PAGE_RULES_H_

#include <cstddef>
#include <set>
#include <string>
#include <string_view>
#include <vector>

namespace kite {

struct PageRules {
  PageRules();
  PageRules(const PageRules&);
  PageRules(PageRules&&);
  PageRules& operator=(const PageRules&);
  PageRules& operator=(PageRules&&);
  ~PageRules();

  bool hiding = true;
  bool generic_hiding = true;
  std::vector<std::string_view> hidden;
  std::vector<std::string_view> styles;
  std::vector<std::string_view> tasks;
  std::set<std::string_view> shown;
};

std::vector<std::string> NamesForHost(std::string_view host,
                                      size_t registry_length);

PageRules FindPageRules(std::string_view sites,
                        const std::vector<std::string>& names);

std::string BuildGenericCss(std::string_view generic,
                            const std::set<std::string_view>& shown);

std::string BuildSiteCss(const PageRules& rules);

std::string BuildPageScript(std::string_view library, const PageRules& rules);

}  // namespace kite

#endif  // CHROME_RENDERER_KITE_PAGE_RULES_H_

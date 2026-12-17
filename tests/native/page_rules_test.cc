#include "chrome/renderer/kite/page_rules.h"

#include <cstdio>
#include <fstream>
#include <iterator>
#include <string>

namespace {

int failures = 0;

void Expect(bool ok, const char* what) {
  if (!ok) {
    ++failures;
    std::printf("FAILED: %s\n", what);
  }
}

std::string ReadFile(const char* path) {
  std::ifstream file(path, std::ios::binary);
  return std::string(std::istreambuf_iterator<char>(file), {});
}

}  // namespace

int main(int argc, char** argv) {
  const auto names = kite::NamesForHost("www.example.co.uk", 5);
  Expect(names == std::vector<std::string>{"www.example.co.uk", "www.example.*",
                                           "example.co.uk", "example.*",
                                           "co.uk", "uk"},
         "names for a host");
  Expect(kite::NamesForHost("localhost", 0) ==
             std::vector<std::string>{"localhost"},
         "names without a registry");
  Expect(kite::NamesForHost("", 0).empty(), "no names for an empty host");

  const std::string sites =
      "a.com\th\t.one\na.com\th\t.two\na.com\tu\t.ad\nb.a.com\tu\t.two\n"
      "c.com\tg\t\nd.com\tn\t\ne.*\tt\t[\"prune\",{}]\nz.com\tc\t.x{top:0!important}\n";
  auto rules = kite::FindPageRules(sites, kite::NamesForHost("b.a.com", 3));
  Expect(kite::BuildSiteCss(rules) == ".one{display:none!important}\n",
         "a subdomain inherits rules and exceptions");
  Expect(kite::BuildGenericCss(".ad\n.ads\n\ndiv > .ad\n", rules.shown) ==
             ".ads{display:none!important}\ndiv > .ad{display:none!important}\n",
         "exceptions leave everything else hidden");
  Expect(!kite::FindPageRules(sites, {"c.com"}).generic_hiding, "generichide");
  Expect(!kite::FindPageRules(sites, {"d.com"}).hiding, "elemhide");
  Expect(kite::BuildSiteCss(kite::FindPageRules(sites, {"z.com"})) ==
             ".x{top:0!important}\n",
         "the last line is found");
  rules = kite::FindPageRules(sites, kite::NamesForHost("www.e.org", 4));
  Expect(kite::BuildPageScript("lib", rules) == "(lib)([[\"prune\",{}]]);",
         "any-ending names carry tasks");
  Expect(kite::BuildPageScript("lib", kite::FindPageRules(sites, {"q.com"}))
             .empty(),
         "no script without tasks");
  Expect(kite::FindPageRules("", {"a.com"}).hidden.empty(), "empty data");

  if (argc == 3) {
    const std::string real = ReadFile(argv[1]);
    size_t checked = 0;
    std::string last;
    for (size_t start = 0; start < real.size();) {
      const size_t end = real.find('\n', start);
      const std::string line = real.substr(start, end - start);
      const std::string host = line.substr(0, line.find('\t'));
      Expect(last <= host, "sites are sorted");
      if (host != last) {
        const auto found = kite::FindPageRules(real, {host});
        Expect(!found.hidden.empty() || !found.shown.empty() ||
                   !found.tasks.empty() || !found.styles.empty() ||
                   !found.generic_hiding || !found.hiding,
               host.c_str());
        ++checked;
      }
      last = host;
      start = end + 1;
    }
    const std::string css = kite::BuildGenericCss(ReadFile(argv[2]), {});
    Expect(css.size() > 150000, "generic rules");
    std::printf("%zu sites looked up, %zu bytes of generic CSS\n", checked,
                css.size());
  }
  std::printf(failures ? "%d failed\n" : "all passed\n", failures);
  return failures ? 1 : 0;
}

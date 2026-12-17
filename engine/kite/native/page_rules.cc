#include "chrome/renderer/kite/page_rules.h"

#include <utility>

namespace kite {

namespace {

constexpr std::string_view kHide = "{display:none!important}\n";
constexpr size_t kSelectorsPerRule = 400;

std::string_view LineAt(std::string_view text, size_t start) {
  const size_t end = text.find('\n', start);
  return text.substr(start, end == std::string_view::npos ? end : end - start);
}

std::string_view HostOf(std::string_view line) {
  return line.substr(0, line.find('\t'));
}

size_t FirstLineFor(std::string_view sites, std::string_view name) {
  size_t low = 0;
  size_t high = sites.size();
  while (low < high) {
    const size_t middle = low + (high - low) / 2;
    size_t start = 0;
    if (middle > 0) {
      const size_t previous = sites.rfind('\n', middle - 1);
      start = previous == std::string_view::npos ? 0 : previous + 1;
    }
    const std::string_view line = LineAt(sites, start);
    if (HostOf(line) < name) {
      low = start + line.size() + 1;
    } else {
      high = start;
    }
  }
  return low;
}

void AddLine(std::string_view line, PageRules& rules) {
  const size_t first = line.find('\t');
  const size_t second = line.find('\t', first + 1);
  if (second == std::string_view::npos || second != first + 2) {
    return;
  }
  const std::string_view value = line.substr(second + 1);
  switch (line[first + 1]) {
    case 'h':
      rules.hidden.push_back(value);
      break;
    case 'u':
      rules.shown.insert(value);
      break;
    case 'c':
      rules.styles.push_back(value);
      break;
    case 't':
      rules.tasks.push_back(value);
      break;
    case 'g':
      rules.generic_hiding = false;
      break;
    case 'n':
      rules.hiding = false;
      break;
    default:
      break;
  }
}

}  // namespace

PageRules::PageRules() = default;
PageRules::PageRules(const PageRules&) = default;
PageRules::PageRules(PageRules&&) = default;
PageRules& PageRules::operator=(const PageRules&) = default;
PageRules& PageRules::operator=(PageRules&&) = default;
PageRules::~PageRules() = default;

std::vector<std::string> NamesForHost(std::string_view host,
                                      size_t registry_length) {
  std::vector<std::string> names;
  const size_t registry_start =
      registry_length > 0 && registry_length < host.size()
          ? host.size() - registry_length
          : std::string_view::npos;
  size_t start = 0;
  while (start < host.size()) {
    const std::string_view name = host.substr(start);
    names.emplace_back(name);
    if (registry_start != std::string_view::npos && start < registry_start) {
      names.emplace_back(host.substr(start, registry_start - start));
      names.back().push_back('*');
    }
    const size_t dot = host.find('.', start);
    if (dot == std::string_view::npos) {
      break;
    }
    start = dot + 1;
  }
  return names;
}

PageRules FindPageRules(std::string_view sites,
                        const std::vector<std::string>& names) {
  PageRules rules;
  for (const std::string& name : names) {
    size_t start = FirstLineFor(sites, name);
    while (start < sites.size()) {
      const std::string_view line = LineAt(sites, start);
      if (HostOf(line) != name) {
        break;
      }
      AddLine(line, rules);
      start += line.size() + 1;
    }
  }
  return rules;
}

std::string BuildGenericCss(std::string_view generic,
                            const std::set<std::string_view>& shown) {
  std::string css;
  css.reserve(generic.size() + generic.size() / 8);
  bool simple = true;
  size_t count = 0;
  size_t start = 0;
  while (start < generic.size()) {
    const std::string_view selector = LineAt(generic, start);
    start += selector.size() + 1;
    if (selector.empty()) {
      if (count > 0) {
        css.append(kHide);
        count = 0;
      }
      simple = false;
      continue;
    }
    if (shown.contains(selector)) {
      continue;
    }
    if (count > 0) {
      css.push_back(',');
    }
    css.append(selector);
    ++count;
    if (!simple || count == kSelectorsPerRule) {
      css.append(kHide);
      count = 0;
    }
  }
  if (count > 0) {
    css.append(kHide);
  }
  return css;
}

std::string BuildSiteCss(const PageRules& rules) {
  std::string css;
  if (!rules.hiding) {
    return css;
  }
  for (std::string_view selector : rules.hidden) {
    if (!rules.shown.contains(selector)) {
      css.append(selector);
      css.append(kHide);
    }
  }
  for (std::string_view style : rules.styles) {
    css.append(style);
    css.push_back('\n');
  }
  return css;
}

std::string BuildPageScript(std::string_view library, const PageRules& rules) {
  if (rules.tasks.empty()) {
    return std::string();
  }
  std::string script = "(";
  script.append(library);
  script.append(")([");
  for (size_t i = 0; i < rules.tasks.size(); ++i) {
    if (i > 0) {
      script.push_back(',');
    }
    script.append(rules.tasks[i]);
  }
  script.append("]);");
  return script;
}

}  // namespace kite

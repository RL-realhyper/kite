#include "chrome/renderer/kite/page_shield.h"

#include <string>
#include <string_view>

#include "base/no_destructor.h"
#include "chrome/grit/kite_shield_resources.h"
#include "components/subresource_filter/content/renderer/subresource_filter_agent.h"
#include "content/public/renderer/render_frame.h"
#include "net/base/registry_controlled_domains/registry_controlled_domain.h"
#include "third_party/blink/public/platform/web_security_origin.h"
#include "third_party/blink/public/platform/web_string.h"
#include "third_party/blink/public/web/web_css_origin.h"
#include "third_party/blink/public/web/web_document.h"
#include "third_party/blink/public/web/web_local_frame.h"
#include "third_party/blink/public/web/web_script_source.h"
#include "ui/base/resource/resource_bundle.h"
#include "url/gurl.h"
#include "url/origin.h"

namespace kite {

namespace {

std::string_view Resource(int id) {
  return ui::ResourceBundle::GetSharedInstance().GetRawDataResource(id);
}

const blink::WebString& SharedGenericCss() {
  static const base::NoDestructor<blink::WebString> css(
      blink::WebString::FromUtf8(
          BuildGenericCss(Resource(IDR_KITE_SHIELD_PAGE_GENERIC), {})));
  return *css;
}

void Insert(blink::WebDocument& document, const blink::WebString& css) {
  document.InsertStyleSheet(css, nullptr, blink::WebCssOrigin::kUser);
}

}  // namespace

PageShield::PageShield(content::RenderFrame* render_frame)
    : content::RenderFrameObserver(render_frame) {}

PageShield::~PageShield() = default;

void PageShield::OnDestruct() {
  delete this;
}

bool PageShield::IsOn() const {
  const auto* agent =
      subresource_filter::SubresourceFilterAgent::Get(render_frame());
  return agent && agent->IsFilteringCurrentDocument();
}

PageRules PageShield::RulesForDocument() const {
  const url::Origin origin =
      render_frame()->GetWebFrame()->GetSecurityOrigin();
  const std::string host =
      origin.opaque()
          ? origin.GetTupleOrPrecursorTupleIfOpaque().host()
          : origin.host();
  const size_t registry_length =
      net::registry_controlled_domains::GetCanonicalHostRegistryLength(
          host, net::registry_controlled_domains::EXCLUDE_UNKNOWN_REGISTRIES,
          net::registry_controlled_domains::EXCLUDE_PRIVATE_REGISTRIES);
  return FindPageRules(
      Resource(IDR_KITE_SHIELD_PAGE_SITES),
      NamesForHost(host, registry_length == std::string::npos
                             ? 0
                             : registry_length));
}

void PageShield::DidClearWindowObject() {
  blink::WebLocalFrame* frame = render_frame()->GetWebFrame();
  const blink::DocumentToken token = frame->GetDocument().Token();
  if (scripted_ == token || !IsOn()) {
    return;
  }
  scripted_ = token;
  const std::string script = BuildPageScript(
      Resource(IDR_KITE_SHIELD_PAGE_SCRIPT), RulesForDocument());
  if (!script.empty()) {
    frame->ExecuteScript(
        blink::WebScriptSource(blink::WebString::FromUtf8(script)));
  }
}

void PageShield::DidCreateDocumentElement() {
  if (!IsOn()) {
    return;
  }
  const PageRules rules = RulesForDocument();
  if (!rules.hiding) {
    return;
  }
  blink::WebDocument document = render_frame()->GetWebFrame()->GetDocument();
  if (rules.generic_hiding) {
    Insert(document, rules.shown.empty()
                         ? SharedGenericCss()
                         : blink::WebString::FromUtf8(BuildGenericCss(
                               Resource(IDR_KITE_SHIELD_PAGE_GENERIC),
                               rules.shown)));
  }
  const std::string css = BuildSiteCss(rules);
  if (!css.empty()) {
    Insert(document, blink::WebString::FromUtf8(css));
  }
}

}  // namespace kite

import kite_features as features

PROFILE = "chrome/browser/profiles/profile.cc"
TRIALS = "components/omnibox/browser/omnibox_field_trial.cc"
REQUESTS = "components/omnibox/browser/remote_suggestions_service.cc"

SWITCH = """      prefs::kSearchSuggestEnabled,
      {},
"""

AMOUNT = "  size_t default_max_matches_per_provider = 3;\n"

KITE_AMOUNT = """  size_t default_max_matches_per_provider =
      provider == AutocompleteProvider::Type::kSearch ? 6 : 3;
"""

PLAIN_REQUEST = "  request->load_flags = net::LOAD_DO_NOT_SAVE_COOKIES;\n"
WITHOUT_COOKIES = "  request->credentials_mode = network::mojom::CredentialsMode::kOmit;\n"
AFTER_REQUEST = (
    "  // Set the SiteForCookies to the request URL's site to avoid cookie blocking.\n",
    "  if (search_terms_args.bypass_cache) {\n",
)


def apply(src):
    features.replace_once(src / PROFILE, SWITCH.format("false"), SWITCH.format("true"))
    features.replace_once(src / TRIALS, AMOUNT, KITE_AMOUNT)
    for following in AFTER_REQUEST:
        features.replace_once(
            src / REQUESTS,
            PLAIN_REQUEST + following,
            PLAIN_REQUEST + WITHOUT_COOKIES + following,
        )

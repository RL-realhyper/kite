from textfiles import read, write


class ExtensionError(Exception):
    pass


SCRAMBLED = {
    "chrome.9oo91e.qjz9zk/webstore": "chrome.google.com/webstore",
    "chromewebstore.9oo91e.qjz9zk/": "chromewebstore.google.com/",
    "clients2.9oo91e.qjz9zk/service/update2/crx": "clients2.google.com/service/update2/crx",
}

ADDRESSES = {
    "extensions/common/extension_urls.cc": (
        "https://chrome.google.com/webstore",
        "https://chromewebstore.google.com/",
        "https://clients2.google.com/service/update2/crx",
    ),
    "extensions/common/api/_api_features.json": ("https://chromewebstore.google.com/*",),
    "chrome/app/extensions_strings.grdp": ('href="https://chrome.google.com/webstore/category/extensions"',),
}

LIST_PAGE = "chrome/browser/resources/extensions/item_list.html.ts"
NOTHING_FOUND = """    <div id="no-search-results" class="empty-list-message"
"""
NOTHING_YET = """    <div id="no-items" class="empty-list-message"
        ?hidden="${!this.shouldShowEmptyItemsMessage_()}">
      <span>$i18nRaw{noExtensionsOrApps}</span>
    </div>
""" + NOTHING_FOUND

SMALL_FIX = [
    [
        "chrome/app/extensions_strings.grdp",
        'href="https://chrome.9oo91e.qjz9zk/webstore/category/extensions"',
        'href="https://chrome.google.com/webstore/category/extensions"',
    ],
    [LIST_PAGE, NOTHING_FOUND, NOTHING_YET],
]

EDITS = {
    LIST_PAGE: [(NOTHING_FOUND, NOTHING_YET)],
    "extensions/browser/webstore_installer.cc": [
        (
            "base::FilePath* g_download_directory_for_tests = nullptr;\n\n[[maybe_unused]]\n",
            "const base::FilePath::CharType kWebstoreDownloadFolder[] =\n"
            '    FILE_PATH_LITERAL("Webstore Downloads");\n\n'
            "base::FilePath* g_download_directory_for_tests = nullptr;\n\n",
        ),
        (
            "                                    InstallSource source) {\n}\n",
            "                                    InstallSource source) {\n"
            "  download_url_ = GetWebstoreInstallURL(extension_id, source);\n"
            "  base::FilePath download_directory =\n"
            "      g_download_directory_for_tests\n"
            "          ? *g_download_directory_for_tests\n"
            "          : ExtensionsBrowserClient::Get()->GetUserDataDir().Append(\n"
            "                kWebstoreDownloadFolder);\n"
            "  GetExtensionFileTaskRunner()->PostTaskAndReplyWithResult(\n"
            "      FROM_HERE,\n"
            "      base::BindOnce(&GetDownloadFilePath, download_directory, extension_id),\n"
            "      base::BindOnce(&WebstoreInstaller::StartDownload, this, extension_id));\n"
            "}\n",
        ),
        (
            "  DCHECK(!crx_installer_.get());\n}\n",
            "  DCHECK(!crx_installer_.get());\n\n"
            "  const InstallApproval* approval = GetAssociatedApproval(download);\n"
            "  DCHECK(approval);\n\n"
            "  crx_installer_ =\n"
            "      ExtensionsBrowserClient::Get()->CreateCrxInstallerFromDownloadItem(\n"
            "          browser_context_, download);\n\n"
            "  crx_installer_->set_expected_id(approval->extension_id);\n"
            "  crx_installer_->set_is_gallery_install(true);\n"
            "  crx_installer_->set_allow_silent_install(true);\n"
            "  crx_installer_->AddInstallerCallback(base::BindOnce(\n"
            "      &WebstoreInstaller::OnInstallerDone, weak_ptr_factory_.GetWeakPtr()));\n"
            "  if (approval->withhold_permissions) {\n"
            "    crx_installer_->set_withhold_permissions();\n"
            "  }\n\n"
            "  crx_installer_->InstallCrx(download.GetFullPath());\n}\n",
        ),
    ],
    "extensions/browser/updater/extension_downloader.cc": [
        (
            "    AddToFetches(fetches_preparing, std::move(task));\n  pending_tasks_.clear();\n\n}\n",
            "    AddToFetches(fetches_preparing, std::move(task));\n  pending_tasks_.clear();\n\n"
            "  for (auto& fetch_list : fetches_preparing) {\n"
            "    for (auto& fetch : fetch_list.second) {\n"
            "      StartUpdateCheck(std::move(fetch));\n"
            "    }\n"
            "  }\n}\n",
        ),
        (
            "  DownloadPingData ping_data;\n"
            "  DownloadPingData* optional_ping_data = nullptr;\n"
            "  if (delegate_->GetPingDataForExtension(task.id, &ping_data))\n"
            "    optional_ping_data = &ping_data;\n",
            "  DownloadPingData* optional_ping_data = nullptr;\n",
        ),
        (
            "    return std::nullopt;\n  }\n\n\n  return update_url;\n}\n",
            "    return std::nullopt;\n  }\n\n"
            "  if (extension_urls::IsWebstoreUpdateUrl(update_url) &&\n"
            "      !update_url.SchemeIsCryptographic()) {\n"
            "    return extension_urls::GetWebstoreUpdateUrl();\n"
            "  }\n\n  return update_url;\n}\n",
        ),
    ],
    "chrome/browser/extensions/updater/extension_updater.cc": [
        (
            "  GURL update_url = GetEffectiveUpdateURL(*extension);\n"
            "  return update_url.is_empty() ||\n"
            "         extension_urls::IsWebstoreUpdateUrl(update_url);\n}\n",
            "  return false;\n}\n",
        ),
    ],
    "chrome/browser/extensions/chrome_content_browser_client_extensions_part.cc": [
        (
            "    GetOriginsRequiringDedicatedProcess() {\n  std::vector<url::Origin> list;\n\n  return list;\n",
            "    GetOriginsRequiringDedicatedProcess() {\n  std::vector<url::Origin> list;\n\n"
            "  list.push_back(url::Origin::Create(extension_urls::GetWebstoreLaunchURL()));\n"
            "  list.push_back(\n"
            "      url::Origin::Create(extension_urls::GetNewWebstoreLaunchURL()));\n\n"
            "  return list;\n",
        ),
    ],
}


def apply(src):
    for name, needed in ADDRESSES.items():
        text = read(src / name)
        for scrambled, real in SCRAMBLED.items():
            text = text.replace(scrambled, real)
        missing = [address for address in needed if address not in text]
        if missing:
            raise ExtensionError(f"{name} changed; not found: {', '.join(missing)}")
        write(src / name, text)
    for name, edits in EDITS.items():
        text = read(src / name)
        for old, new in edits:
            if new in text:
                continue
            if text.count(old) != 1:
                raise ExtensionError(f"expected text not found exactly once in {name}: {old.strip()[:80]}")
            text = text.replace(old, new, 1)
        write(src / name, text)

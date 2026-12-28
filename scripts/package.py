"""Build, test, then package only reviewed files using the standard library."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo
from hashlib import sha256
from subprocess import run
from xml.etree import ElementTree
from xml.sax.saxutils import escape, quoteattr
from io import BytesIO
import json
import re

root = Path(__file__).resolve().parents[1]
run(["node", "scripts/build.cjs"], cwd=root, check=True)
run(["node", "--test", "test/*.test.cjs"], cwd=root, check=True)
meta = json.loads((root / "package.json").read_text(encoding="utf8"))
for key in ("publisher", "name", "version"):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]*", meta[key]):
        raise ValueError(key)

files = [
    "package.json",
    "modules/CodeChanEggs/CodeChanEggs.psm1",
    "modules/CodeChanEggs/CodeChanEggs.psd1",
    "LICENSE",
    "ASSET_LICENSE.md",
    "THIRD_PARTY_NOTICES.md",
    "README.md",
    "README.tr.md",
    "CHANGELOG.md",
    "docs/SETTINGS.md",
    "docs/TECHNICAL.md",
    "docs/TROUBLESHOOTING.md",
    "docs/DEVELOPMENT.md",
    "docs/tr/SETTINGS.md",
    "docs/tr/TECHNICAL.md",
    "docs/tr/TROUBLESHOOTING.md",
    "docs/tr/DEVELOPMENT.md",
]
files += [f"out/{m}.js" for m in "audio controller eggs events extension settings shell-eggs visuals".split()]
files += [f"assets/{m}.wav" for m in (
    "startup",
    "editor.enter",
    "build.started",
    "build.succeeded",
    "build.failed",
    "build.cancelled",
)]

display_name = escape(meta["displayName"])
description = escape(meta["description"])
categories = escape(",".join(meta.get("categories", ["Other"])))
keywords = meta.get("keywords", [])
if not isinstance(keywords, list) or not all(isinstance(k, str) and k.strip() for k in keywords):
    raise ValueError("keywords")
tags = escape(",".join(keywords))

repository = meta["repository"]["url"]
links = {
    "Source": repository,
    "Getstarted": repository,
    "GitHub": repository,
    "Support": meta["bugs"]["url"],
    "Learn": meta["homepage"],
}
link_properties = "\n".join(
    f'<Property Id="Microsoft.VisualStudio.Services.Links.{key}" Value={quoteattr(url)}/>'
    for key, url in links.items()
)

manifest = f"""<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
<Metadata>
<Identity Language="en-US" Id="{meta['name']}" Version="{meta['version']}" Publisher="{meta['publisher']}"/>
<DisplayName>{display_name}</DisplayName><Description>{description}</Description>
<Tags>{tags}</Tags>
<Categories>{categories}</Categories><License>extension/LICENSE</License>
<GalleryFlags>Public</GalleryFlags>
<Properties>
{link_properties}
<Property Id="Microsoft.VisualStudio.Services.GitHubFlavoredMarkdown" Value="true"/>
<Property Id="Microsoft.VisualStudio.Services.Content.Pricing" Value="Free"/>
<Property Id="Microsoft.VisualStudio.Code.Engine" Value="{escape(meta['engines']['vscode'])}"/>
<Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui"/>
</Properties></Metadata>
<Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/>
<Assets>
<Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.Changelog" Path="extension/CHANGELOG.md" Addressable="true"/>
<Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true"/>
</Assets></PackageManifest>"""

content_types = {
    "vsixmanifest": "text/xml",
    "json": "application/json",
    "psd1": "text/plain",
    "psm1": "text/plain",
    "js": "application/javascript",
    "md": "text/markdown",
    "wav": "audio/wav",
}
overrides = {"/extension/LICENSE": "text/plain"}

types = (
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
    + "".join(f'<Default Extension="{ext}" ContentType="{mime}"/>\n' for ext, mime in content_types.items())
    + "".join(f'<Override PartName="{part}" ContentType="{mime}"/>\n' for part, mime in overrides.items())
    + "</Types>"
)

entries = {"[Content_Types].xml": types.encode("utf8"), "extension.vsixmanifest": manifest.encode("utf8")}
for xml in entries.values():
    ElementTree.fromstring(xml)
for name in files:
    path = root / name
    if str(path.resolve()) != str(path) or not path.is_file():
        raise ValueError(name)
    part_name = "/extension/" + name
    ext = path.suffix.lstrip(".").lower()
    if part_name not in overrides and ext not in content_types:
        raise ValueError(f"Unmapped content type for {name}")
    entries["extension/" + name] = path.read_bytes()

buffer = BytesIO()
with ZipFile(buffer, "w") as archive:
    for name, data in entries.items():
        archive.writestr(ZipInfo(name), data)
with ZipFile(buffer) as archive:
    if archive.namelist() != list(entries) or archive.testzip() is not None:
        raise ValueError("Unexpected ZIP contents")
    for name, data in entries.items():
        if archive.read(name) != data:
            raise ValueError(name)
        print(name, len(data))

target = root / f"{meta['name']}-{meta['version']}.vsix"
if target.is_symlink():
    raise ValueError(target.name)
target.write_bytes(buffer.getvalue())
print(target.name, sha256(target.read_bytes()).hexdigest())

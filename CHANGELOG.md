# Changelog

**Language:** **English** · [Türkçe](#sürüm-notları)

## 1.2.0 · 2026-12-29

Per-sound audio controls in VS Code Settings UI for **CodeChan** (`kawaiisource.codechan-effects`).

- **Per-Sound Enable & Volume Settings:** Added independent on/off checkboxes (`codechan.audio.<sound>.enabled`) and volume multipliers (`codechan.audio.<sound>.volume`, `0`–`1`) directly below `codechan.volume` in VS Code Settings UI for all six sounds (`startup`, `enter`, `buildStarted`, `buildSucceeded`, `buildFailed`, and `buildCancelled`). Muting or lowering an individual sound leaves visual badges and other sounds unaffected, while master `codechan.volume` and `codechan.audio.enabled` scale or mute all sounds together without overwriting per-sound values.
- **Backwards Compatibility:** Existing `codechan.events.<id>.audio.enabled` and `.volume` User Settings continue to work unchanged when the corresponding Settings UI control is unset; explicit Settings UI values take precedence. All new settings use `application` scope.

## 1.1.3 · 2026-12-29

Enter detection reliability fix for **CodeChan** (`kawaiisource.codechan-effects`).

- **Enter Detection Fix (`YATTA!`):** Fixed a bug where pressing Enter in the middle of a file or after returning to earlier lines could drop the `YATTA!` badge and Enter sound when VS Code emitted an intermediate selection event at the original caret position before the dirty-state notification and final caret move.
- **No Configuration Changes:** Extension ID (`kawaiisource.codechan-effects`), display name (**CodeChan Effects**), minimum VS Code version (`^1.99.0`), settings, commands, and native Enter behavior remain unchanged.

## 1.1.2 · 2026-12-28

VS Code Marketplace VSIX metadata fix for **CodeChan** (`kawaiisource.codechan-effects`).

- **Marketplace Details & Asset Metadata Fix:** Updated VSIX `extension.vsixmanifest` `<Asset>` declarations to use standard unprefixed `Addressable="true"` (replacing `d:Addressable="true"`) and added standard UTF-8 XML declarations to `extension.vsixmanifest` and `[Content_Types].xml`, matching `@vscode/vsce` so VS Code Marketplace renders README, Changelog, and License assets.
- **No Runtime Changes:** Extension ID (`kawaiisource.codechan-effects`), display name (**CodeChan Effects**), minimum VS Code version (`^1.99.0`), settings, commands, and features remain unchanged.

## 1.1.1 · 2026-12-28

VS Code Marketplace packaging update for **CodeChan** (`VS Code 1.99+`).

- **Marketplace Identity Update:** Updated the technical extension identifier from `codechan` to `codechan-effects` (`kawaiisource.codechan-effects`) and the Marketplace display name to **CodeChan Effects** while preserving the **CodeChan** brand and `^1.99.0` minimum VS Code version.
- **Compatibility & Upgrade Note:** All `codechan.*` User Settings, commands, sounds, visuals, and optional terminal features remain unchanged. Because VS Code treats a new extension ID as a separate package, users upgrading from an earlier local VSIX (`kawaiisource.codechan` or `codechan-local.codechan`) should uninstall the previous extension to avoid duplicate activation or command conflicts.

## 1.1.0 · 2026-12-28

First public release of **CodeChan** for desktop VS Code (`1.99+`).

- **Editor & Build Feedback:** Short, offline audio and visual feedback for VS Code startup, Enter key presses (`YATTA!` line badges with overlapping Enter sound mixing), and foreground build tasks (`BUILDING…`, `BUILD SUCCESS!` with confetti, `NANI?! / BUILD FAILED`).
- **Customization & Privacy:** Live User Settings (`application` scope), independent audio/visual toggles, `codechan.reducedMotion` static mode, and support for custom local PCM16 `.wav` files — zero runtime dependencies, no telemetry, and no network calls.
- **Terminal Commands:** Added `swarm it` and `impress me` terminal commands.

---

# Sürüm Notları

**Dil:** [English](#changelog) · **Türkçe**

## 1.2.0 · 2026-12-29

**CodeChan** (`kawaiisource.codechan-effects`) için VS Code Ayarlar arayüzünde tekil ses kontrolleri.

- **Tekil Ses Aç/Kapa ve Ses Düzeyi Ayarları:** Altı ses efektinin tamamı (`startup`, `enter`, `buildStarted`, `buildSucceeded`, `buildFailed`, `buildCancelled`) için VS Code Ayarlar arayüzünde doğrudan `codechan.volume` altında bağımsız aç/kapa onay kutuları (`codechan.audio.<ses>.enabled`) ve ses düzeyi çarpanları (`codechan.audio.<ses>.volume`, `0`–`1`) eklendi. Tek bir sesi kısmak veya kapatmak görsel rozetleri ve diğer sesleri etkilemez; ana `codechan.volume` ve `codechan.audio.enabled` ayarları ise tekil değerleri bozmadan tüm sesleri birlikte ölçekler veya susturur.
- **Geriye Dönük Uyumluluk:** İlgili Settings UI anahtarı ayarlanmadığında mevcut `codechan.events.<id>.audio.enabled` ve `.volume` Kullanıcı Ayarları aynen çalışmayı sürdürür; açıkça ayarlanan Settings UI değerleri önceliklidir. Tüm yeni ayarlar `application` kapsamındadır.

## 1.1.3 · 2026-12-29

**CodeChan** (`kawaiisource.codechan-effects`) için Enter algılama güvenilirliği düzeltmesi.

- **Enter Algılama Düzeltmesi (`YATTA!`):** Dosya ortasındaki satırlarda veya önceki satırlara geri dönüldüğünde, VS Code kirli durum (dirty) bildirimi ve imlecin yeni satıra geçişinden önce eski imleç konumunu tekrar bildirdiğinde `YATTA!` rozetinin ve Enter sesinin düşmesine yol açan hata giderildi.
- **Yapılandırma Değişikliği Yok:** Extension ID (`kawaiisource.codechan-effects`), görünen ad (**CodeChan Effects**), en düşük VS Code sürümü (`^1.99.0`), ayarlar, komutlar ve yerel Enter davranışı aynen korundu.

## 1.1.2 · 2026-12-28

**CodeChan** (`kawaiisource.codechan-effects`) için VS Code Marketplace VSIX metadata düzeltmesi.

- **Marketplace Details ve Varlık Metadata Düzeltmesi:** VS Code Marketplace üzerinde README, Changelog ve License varlıklarının sunulabilmesi için VSIX `extension.vsixmanifest` `<Asset>` tanımları `@vscode/vsce` ile uyumlu ön eksiz `Addressable="true"` biçimine (`d:Addressable="true"` yerine) güncellendi; `extension.vsixmanifest` ve `[Content_Types].xml` için standart UTF-8 XML bildirimi eklendi.
- **Çalışma Zamanı Değişikliği Yok:** Extension ID (`kawaiisource.codechan-effects`), görünen ad (**CodeChan Effects**), en düşük VS Code sürümü (`^1.99.0`), ayarlar, komutlar ve özellikler aynen korundu.

## 1.1.1 · 2026-12-28

**CodeChan** (`VS Code 1.99+`) için VS Code Marketplace paketleme güncellemesi.

- **Marketplace Kimlik Güncellemesi:** **CodeChan** markası ve `^1.99.0` en düşük VS Code sürümü korunarak VS Code Marketplace yayını için teknik uzantı adı `codechan` yerine `codechan-effects` (`kawaiisource.codechan-effects`), Marketplace görünen adı ise **CodeChan Effects** olarak güncellendi.
- **Uyumluluk ve Yükseltme Notu:** Tüm `codechan.*` Kullanıcı Ayarları, komutlar, sesler, görseller ve isteğe bağlı terminal özellikleri aynen korundu. VS Code yeni extension ID'yi ayrı bir paket olarak gördüğünden, daha önce yerel VSIX (`kawaiisource.codechan` veya `codechan-local.codechan`) kurmuş kullanıcılar çakışan etkinleştirme veya komut hatalarını önlemek için önceki uzantıyı kaldırmalıdır.

## 1.1.0 · 2026-12-28

Masaüstü VS Code (`1.99+`) için **CodeChan**'ın ilk halka açık sürümü.

- **Editör ve Build Geri Bildirimi:** VS Code açılışı, Enter basışları (örtüşen Enter sesi ve her satırda bağımsız `YATTA!` rozetleri) ve ön plan build görevleri (`BUILDING…`, konfetili `BUILD SUCCESS!`, `NANI?! / BUILD FAILED`) için kısa ve çevrimdışı ses/görsel geri bildirim.
- **Kişiselleştirme ve Gizlilik:** Anında uygulanan Kullanıcı Ayarları (`application` kapsamı), bağımsız ses/görsel anahtarları, sabit görünüm için `codechan.reducedMotion` ve yerel PCM16 `.wav` desteği — sıfır çalışma zamanı bağımlılığı, telemetri yok, ağ çağrısı yok.
- **Terminal Komutları:** `swarm it` ve `impress me` terminal komutları eklendi.

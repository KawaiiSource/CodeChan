# Changelog

**Language:** **English** · [Türkçe](#sürüm-notları)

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

## 1.1.1 · 2026-12-28

**CodeChan** (`VS Code 1.99+`) için VS Code Marketplace paketleme güncellemesi.

- **Marketplace Kimlik Güncellemesi:** **CodeChan** markası ve `^1.99.0` en düşük VS Code sürümü korunarak VS Code Marketplace yayını için teknik uzantı adı `codechan` yerine `codechan-effects` (`kawaiisource.codechan-effects`), Marketplace görünen adı ise **CodeChan Effects** olarak güncellendi.
- **Uyumluluk ve Yükseltme Notu:** Tüm `codechan.*` Kullanıcı Ayarları, komutlar, sesler, görseller ve isteğe bağlı terminal özellikleri aynen korundu. VS Code yeni extension ID'yi ayrı bir paket olarak gördüğünden, daha önce yerel VSIX (`kawaiisource.codechan` veya `codechan-local.codechan`) kurmuş kullanıcılar çakışan etkinleştirme veya komut hatalarını önlemek için önceki uzantıyı kaldırmalıdır.

## 1.1.0 · 2026-12-28

Masaüstü VS Code (`1.99+`) için **CodeChan**'ın ilk halka açık sürümü.

- **Editör ve Build Geri Bildirimi:** VS Code açılışı, Enter basışları (örtüşen Enter sesi ve her satırda bağımsız `YATTA!` rozetleri) ve ön plan build görevleri (`BUILDING…`, konfetili `BUILD SUCCESS!`, `NANI?! / BUILD FAILED`) için kısa ve çevrimdışı ses/görsel geri bildirim.
- **Kişiselleştirme ve Gizlilik:** Anında uygulanan Kullanıcı Ayarları (`application` kapsamı), bağımsız ses/görsel anahtarları, sabit görünüm için `codechan.reducedMotion` ve yerel PCM16 `.wav` desteği — sıfır çalışma zamanı bağımlılığı, telemetri yok, ağ çağrısı yok.
- **Terminal Komutları:** `swarm it` ve `impress me` terminal komutları eklendi.

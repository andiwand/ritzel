# Firmware updates

**Source.** The owner’s Android Cyclist 5.4.8 installation and Shimano’s
[release list](https://bike.shimano.com/en-UK/products/apps/firmware-update.html)
describe different sets of files. A published version does not establish that a specific
bike can receive it. The public website uses the [offline list](cyclist.md#offline-firmware-list).

## What Cyclist checks

**Source.** Observed in the Android application’s update workflow. These are responsibilities
of the cited classes. Individual routes depend on the unit.

| Stage | Evidence |
|---|---|
| Identify | The reference unit constructors include generation 4 bootloader information. The RD-R7150 belongs to a family with multiple firmware components. |
| Select | `FirmwareUpdateLogic.selectFirmwareFile` considers the substrate number and version. `FirmwareFileUtil.checkFirmwareFiles` considers unit generation and embedded series and unit information. |
| Preflight | `FirmwareUpdateTask` checks the file set, Bluetooth connection, signal, mobile battery and charging state. It has separate failure cases for bike power and a charger connected to a wireless rear derailleur. |
| Transfer | `FirmwareUpdateLogic` separates standard and wireless module updates, records work in progress, invokes a writer and checks the connection afterward. |
| Recovery | `FirmwareRestorator` handles interrupted units using bootloader information and a separate restoration flow. An ordinary settings read cannot establish recovery. |

**Source.** [Shimano FAQ N-7010](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html)
requires wiring the shifter into the E-TUBE network through the battery or a junction.
The phone still connects to the rear derailleur over Bluetooth. The
[Cyclist manual](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=41)
describes escalation to E-TUBE PROJECT Professional after repeated recovery failures.

## Where updates come from

**Source.** [Cyclist’s Update tab](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=34)
has a separate download check. In Android Cyclist 5.4.8, `PickupFirmwareFilesTask` considers
the base name, substrate, version and files already available. `UpdateCheckDownloadTask`
uses each download record’s URL, filename, checksum and temporary and final paths.
A URL cannot be inferred from a release number.

**Source.** A [third-party account of Cyclist 5.4.2](https://grell.dev/blog/di2_downgrade)
describes a catalog indexed by the app version. The owner's 5.4.8 APK contains the same
catalog path prefix and download URL field.

**Measured online on 2027-01-02.** One HTTPS GET for the 5.4.8 catalog, without
credentials or bike data, returned HTTP 403 and an HTML denial page. We received no
catalog, image URL or firmware. The response does not establish why access was denied
or whether the image itself requires authentication.

**Source.** `ETubeApplication.onCreate` passes the app’s files directory as the base for
`ApplicationDirectoryManager`. The firmware subdirectory is `FW`. This is
[app-private storage](https://developer.android.com/training/data-storage/app-specific).
Copying the installed APK omits later downloads. No export or public image link was found.

**Source.** [Professional’s Latest version check](https://si.shimano.com/en/pdfs/um/7J4WA/UM-7J4WA-022-ENG.pdf#page=93)
fetches files on Windows. A [third-party V5 directory listing](https://www.emax-tuning.com/Firmware-Downgrade-STePS-in_general.pdf#page=3)
reports `C:\ProgramData\E-TUBE PROJECT Professional V5\FW`. We have not verified that path
or the presence of the lever image on a Windows installation. Only inspect original files
that are already accessible. Never change names, substitute files or modify the cache.

## Local inventory

**Measured offline on 2027-01-02.** The [inventory tool](../tools/firmware.py) verified the
APK against the public signing certificate of the reference installation and checked its
package name. The five matching assets in this copy were as follows.

| Family | Version | Bytes | Series | Unit | MCU generation | Required Cyclist |
|---|---|---:|---:|---:|---:|---|
| RDR7150-D | 4.3.1 | 120148 | 45 | 4 | 1 | 5.4.4 |
| 3RDR7150-D | 4.3.1 | 120148 | 45 | 4 | 3 | 5.4.4 |
| FDR7150 | 4.2.0 | 70432 | 45 | 3 | 1 | 5.0.4 |
| BTDN300 | 4.2.0 | 124608 | 37 | 0 | 1 | 5.0.0 |
| STR7170 | 4.3.0 | 84364 | 45 | 1 | 1 | 5.0.4 |

**Source.** Cyclist 5.4.8, `DcasxFirmwareFile.getEmbedInfos` and `FirmwareFile`.
Offset 16 packs major and minor into the high and low nibbles. Offsets 17 and 18
hold subminor and revision. Offsets 40–43 hold series, unit, DCAS version and
microcontroller generation. Bytes 44–46 give the required app version.
`RDR7150Unit` lists generations 1 and 3. This field is distinct from the bootloader
generation and the substrate number.

**Measured offline.** All five files have revision 0 and DCAS version 4. In all five,
the little-endian value at offsets 24–27 equals the file length. Ritzel requires these
observations to hold for this format. Other formats remain unverified.

**Measured offline.** The two rear files had different SHA-256 digests. Neither is the
installed 4.4.0 version. The bundled shifter version already matches the [bike](bike.md).
Neither shifter’s listed 4.4.0 image is present. The APK certificate check identifies the
reference Android signer only. An exported inventory can be edited. It conveys no authority
to install an image.

**Source.** The [browser review](../website/app/updates.js) saves one target with the two
Cyclist observations and compares a later reading against all 23 fields. It excludes the
Bluetooth version from the component comparison. A settings backup contains no rollback
image or pairing data. Changing either lever’s firmware invalidates the tested 4.3.0 write
profile in both the Pixel and direct tools.

## Wired access

**Source.** For the [lever wiring options](https://bike.shimano.com/en-UK/support-and-service/faq/EPC0A.html)
Shimano lists one EW-SD300-I cable via the battery, or an EW-JC304 junction and two
EW-SD300-I cables. Both use the TL-EW300 plug tool. This wiring leaves the Bluetooth
link to the rear derailleur in place.

**Source.** [E-TUBE PROJECT Professional](https://bike.shimano.com/products/apps/e-tube-project-professional.html)
uses a Windows PC. Its [shifter instructions](https://si.shimano.com/en/pdfs/um/7J4WA/UM-7J4WA-016-ENG.pdf#page=21)
show the SM-PCE02 connected to one lever or through another wired unit.
[Shimano’s kit list](https://si.shimano.com/ja/pdfs/sm/CY25_GENUINE_PARTS/CY25_GENUINE_PARTS_O.pdf#page=50)
distinguishes SD300 and SD50 PC link cables.

**Source.**
The [USB driver listing](https://treexy.com/products/driver-fusion/database/universal-serial-bus-controllers/shimano/sm-pce02/)
and [serial port listing](https://treexy.com/products/driver-fusion/database/ports-com-lpt-serial/shimano/sm-pce02/)
both report `1e44:7151`. The [chooser](../website/app/wired.js) filters by that pair
using [Web Serial](https://developer.chrome.com/docs/capabilities/serial) or
[WebUSB](https://developer.chrome.com/docs/capabilities/usb). Browser and driver support
can differ. WebUSB checks for a pair of bulk endpoints on the same alternate interface.
Web Serial reports whether a matching port is visible. Neither opens a port, claims an
interface or reads a serial number. The manual version checks use the owner’s entries.
Only Shimano’s software communicates with the adapter.

**Source.** [Shimano’s 4.4.0 release notes](https://bike.shimano.com/en-UK/products/apps/firmware-update.html)
restrict pairing to compatible levers and rear derailleurs. Confirm compatibility in
E-TUBE. A matching version does not prove that the pairing survived.

## Offline rehearsal and remaining evidence

**Measured offline.** Chromium and WebKit staged the original ST-R7170 image from the
reference APK. The [browser](../website/app/images.js) reads one bounded ZIP member using
the v2 inventory, rechecks its header and SHA-256, and rejects ambiguous selections.
Both browsers recognized all five individual images by hashes from the verified APK.
Other versions get structural checks only. Their origin remains unknown.
The original file failed the target version check as expected. Tests used a synthetic
target and simulated adapters. The rehearsal overwrites a memory buffer partially and
fully, then checks the restored copy each time. It models no Shimano transport or flash layout.

**Unknown.** The actual adapter and the bike’s hardware revision have not been verified.
There is no verified transfer, restart or interrupted-update recovery on a test component.
A same-version file cannot establish that an earlier image can be reinstalled. Before any
device write, verify target identity, power and link checks, acknowledgements, completion,
preservation of pairing and settings, and recovery on suitable test hardware. Ritzel sends
no firmware commands or images to the bike.

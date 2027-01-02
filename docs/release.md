# Release review

Checked 2 January 2027. This review covers the repository and public sources. Distribution remains open.

## Identity and privacy

Keep **Ritzel** as the working name. The Android namespace, application ID and built debug APK
agree on `at.stefl.ritzel`. The APK label is Ritzel and its manifest has no internet permission.
The Mac native host uses the same identifier. Confirm store availability and trademark clearance
before publication. Describe Shimano compatibility without implying endorsement.

Ship the site separately from the local setup tools. Exclude private captures, APKs, passkeys,
serial numbers and local host registrations. Keep the separately installed
[Swift Click revision](../tools/README.md#prepare) out of distribution. Review GPLv3 obligations
before distributing any integrated product. A separate checkout alone does not settle them.

## Terms and warranty

- The [Cyclist terms URL](https://bike.shimano.com/en-UK/products/apps/tou/tou-e-tube-project-cyclist.html)
  names SHIMANO CONNECT Lab in the June 2024 text. Verify the actual agreement for the installed
  Cyclist version and region before distribution. The [Cyclist manual](https://si.shimano.com/en/pdfs/um/7J4MA/UM-7J4MA-008-ENG.pdf#page=11)
  describes the in-app agreement.
- [EU Directive 2009/24/EC, Articles 5, 6 and 8](https://eur-lex.europa.eu/legal-content/en/TXT/?uri=CELEX%3A32009L0024)
  distinguishes observing a program during lawful use from decompilation for interoperability.
  The latter has conditions including lawful access, necessity, unavailable information and limited
  scope. Use and disclosure are restricted. Check applicable national law and the evidence for
  each condition with counsel. Retain independently written code and necessary protocol facts only.
- [Shimano’s European warranty](https://bike.shimano.com/en-UK/support-and-service/warranty.html)
  excludes damage resulting from causes including improper repair, misuse and modification.
  Coverage depends on the applicable terms and cause of damage. Avoid blanket claims about coverage.

## Before offering real changes

Verify the release build on the intended bike and firmware. Check owner consent, backup reopening,
readback, undo and a fresh Cyclist comparison. Exercise interrupted sessions and confirm shifting
after exit. Publish the exact supported pairings and tested operations. Keep firmware installation
in E-TUBE.

"""One owner-authorized Di2 login on macOS."""

import asyncio
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import re
import subprocess
import sys

from bleak import BleakClient
from bleak.exc import BleakError
from ritzel_di2 import uuid
from ritzel_di2.ble import LinkError, scan

from tools.session_lock import owner_session
from tools.cyclist import SWITCH_LABELS, save
from tools.switches import ButtonCheck, CheckError, LeverCheck, SettingsCheck
from tools.unit_settings import RearSettingsCheck

REVISION = "d6c4da2bd07d02a42763b5bc860d784a047830ac"
CHECKOUT = Path(__file__).resolve().parents[1] / "build" / "swift-click"

# Wireless values from Cyclist's SwitchCondition model. See spec/telemetry.md for measurements.
FUNCTIONS = {
    2: "Front up", 3: "Front down", 4: "Rear up", 5: "Rear down",
    9: "RD function", 15: "Front next",
    **{19 + channel: f"D-FLY {channel}" for channel in range(1, 5)},
}
LABELS = {code: SWITCH_LABELS[name] for code, name in FUNCTIONS.items()}
PADDLES = ("Left X", "Left Y", "Right X", "Right Y")


def save_paddles(directory, result):
    try:
        (lx, ly), (rx, ry) = result
        readings = {key: FUNCTIONS[code] for key, code in zip(PADDLES, (lx, ly, rx, ry), strict=True)}
    except (KeyError, ValueError):
        raise CheckError("Incomplete or unknown functions. No file saved.") from None
    stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return save(directory, readings, stamp[:10], captured_at=stamp, source="Live paddles")


def reference(path, *, live=False):
    """Accept only the expected source and four recognized assignments."""
    sources = ("Live paddles",) if live else ("Cyclist 5.4.8", "Cyclist notes")
    try:
        with path.open("rb") as file:
            data = file.read(16385)
        if len(data) <= 16384:
            record = json.loads(data)
            if record["format"] == "ritzel-observation-v1" and record["source"] in sources:
                codes = {label: code for code, label in FUNCTIONS.items()}
                return tuple(codes[record["readings"][key]] for key in PADDLES)
    except (OSError, KeyError, TypeError, ValueError, RecursionError):
        pass
    if live:
        raise CheckError("Could not reopen the saved paddle reading.")
    raise CheckError("Choose a Cyclist observation with all four supported switch functions.")


def compare_switches(expected, result):
    left, right = result
    for key, code, target in zip(PADDLES, (*left, *right), expected, strict=True):
        if code not in LABELS:
            raise CheckError("Unknown paddle function. Comparison incomplete.")
        if code != target:
            raise CheckError(f"{key} differs from Cyclist. Expected {LABELS[target]}, received {LABELS[code]}.")
    print("All four live functions match the Cyclist observation. Saved settings remain unverified.")


def load_provider():
    git = ["git", "-C", str(CHECKOUT)]
    try:
        head = subprocess.check_output([*git, "rev-parse", "HEAD"], stderr=subprocess.DEVNULL)
        changes = subprocess.check_output([*git, "status", "--porcelain", "--", "swift_click"])
    except (OSError, subprocess.CalledProcessError):
        raise CheckError("Install the pinned Swift Click checkout first.") from None
    if head.decode().strip() != REVISION or changes:
        raise CheckError("Use the unmodified Swift Click revision in the instructions.")
    sys.path.insert(0, str(CHECKOUT))
    from swift_click.ble import etube

    return etube


def ask_owner(name, *, switches=False, save_switches=False, settings=False, units=False, assignment=None):
    from AppKit import (
        NSAlert, NSAlertFirstButtonReturn, NSApplication, NSApplicationActivationPolicyAccessory,
        NSSecureTextField,
    )

    app = NSApplication.sharedApplication()
    app.setActivationPolicy_(NSApplicationActivationPolicyAccessory)
    alert = NSAlert.alloc().init()
    action = "Read paddle functions" if switches else "Check Di2 login"
    notice = (
        "Only continue with the RD-R7150 secured on a stand and shifting normally. "
        "Button mode stops shifting temporarily. Wait for the cue before pressing the paddles."
        if switches else "Shifting may pause."
    )
    storage = "Only the time and four functions will be saved locally." if save_switches else "Nothing will be saved."
    if settings or units:
        action = "Read rear derailleur settings" if units else "Read Di2 settings"
        notice = "Secure the RD-R7150 bike on a stand. Shifting pauses briefly. Leave the paddles alone."
        storage = "Only the time and recognized settings will be saved locally."
    if units:
        notice += " Experimental. Requests eight readings from the rear derailleur. No setting changes."
    if assignment:
        action = assignment
        notice = (
            "Experimental write. Confirm you verified the change and undo in Cyclist on this "
            "backed-up RD-R7150 with ST-R7170 levers. This replaces the previous paddle function. "
            "Proceed only if shifting is normal and the bike is on a stand. Shifting pauses. Follow the paddle prompts. "
            "An interruption may require recovery in Cyclist."
        )
        storage = "The original assignments will be saved locally."
    alert.setMessageText_(f"Ritzel · {action}")
    alert.setInformativeText_(
        f"Selected bike: {name}\n\nOnly continue with your own stationary bike. "
        f"Disconnect E-TUBE first. {notice} Enter the bike's six-digit passkey "
        f"for one local login. {storage}"
    )
    field = NSSecureTextField.alloc().initWithFrame_(((0, 0), (300, 26)))
    alert.setAccessoryView_(field)
    alert.addButtonWithTitle_(action)
    alert.addButtonWithTitle_("Cancel").setKeyEquivalent_("\x1b")
    alert.window().setInitialFirstResponder_(field)
    app.activateIgnoringOtherApps_(True)
    try:
        if alert.runModal() == NSAlertFirstButtonReturn:
            return str(field.stringValue())
    finally:
        field.setStringValue_("")


async def authenticate(client, provider, passkey):
    """Accept only two ordered positive replies from this connection."""
    control = provider.AUTH_CONTROL
    for characteristic in (uuid("gears")[1], provider.AUTH_NONCE, control):
        if client.services.get_characteristic(characteristic) is None:
            raise CheckError("Required Di2 characteristics are missing.")

    nonce = await client.read_gatt_char(provider.AUTH_NONCE)
    if len(nonce) != 16:
        raise CheckError("Unexpected login challenge. Stopped.")
    frames = provider.login_frames(bytes(nonce), passkey)
    if len(frames) != 2 or any(len(f) != 17 or f[0] != i for i, f in enumerate(frames, 1)):
        raise CheckError("Unexpected login request. Stopped.")

    replies = asyncio.Queue(maxsize=2)

    def receive(_, value):
        reply = provider.login_reply(bytes(value))
        if reply is not None and not replies.full():
            replies.put_nowait(reply)

    await client.start_notify(control, receive)
    for step, frame in enumerate(frames, 1):
        if not client.is_connected or not replies.empty():
            raise CheckError("Interrupted or unexpected login sequence.")
        data = provider.guard_write(control, frame)
        try:
            await client.write_gatt_char(control, data, response=True)
        except (BleakError, OSError):
            # Some Di2 versions send a verdict even when the GATT write reports an error.
            # Never resend. Only the matching positive indication can advance the login.
            pass
        received, accepted = await asyncio.wait_for(replies.get(), timeout=6)
        if received != step or not replies.empty():
            raise CheckError("Unexpected login reply. Stopped.")
        if not accepted:
            raise CheckError("The bike refused the login. No retry.")
        if not client.is_connected:
            raise CheckError("The bike disconnected during login.")


async def disconnect(client):
    try:
        await asyncio.wait_for(client.disconnect(), timeout=10)
    except Exception:
        raise CheckError("Disconnection not confirmed. Check Bluetooth and shifting.") from None
    if client.is_connected:
        raise CheckError("Bluetooth still connected. Check the bike.")


async def check(choice, provider, passkey, *, switches=None):
    if not re.fullmatch(r"[0-9]{6}", passkey):
        raise CheckError("Enter exactly six digits.")
    client = BleakClient(
        choice._device, timeout=30, disconnected_callback=switches.disconnected if switches else None
    )
    stage = "connecting to the bike"
    try:
        async with asyncio.timeout(75):
            await client.connect()
            if switches:
                stage = "checking button mode support"
                switches.preflight(client)
            stage = "checking the owner login"
            await authenticate(client, provider, passkey)
        if switches:
            stage = "reading setup notifications"
            return await switches.read(client)
    except (CheckError, TimeoutError):
        raise
    except Exception:
        raise CheckError(f"Check failed while {stage}. No retry.") from None
    finally:
        cleanup = asyncio.create_task(disconnect(client))
        try:
            await asyncio.shield(cleanup)
        except asyncio.CancelledError:
            await cleanup
            raise


async def select_bike():
    print("Looking for one Shimano bike. Keep it stationary.", flush=True)
    for _ in range(12):
        try:
            choices = await scan(5)
        except LinkError:
            raise CheckError("Scan failed. Check Mac Bluetooth and app permissions.") from None
        if choices:
            break
    if not choices:
        raise CheckError("No Shimano bike found in one minute. Check discovery mode and disconnect E-TUBE.")
    if len(choices) > 1:
        raise CheckError("Multiple Shimano bikes found. No connection made.")
    choice = choices[0]
    if not choice.name or not choice.name.strip():
        raise CheckError("The Shimano bike advertised no name. No connection made.")
    if not choice.name.isprintable() or len(choice.name) > 64:
        raise CheckError("Cannot display the bike name safely.")
    print("One bike found. Confirm its name in the Mac dialog.", flush=True)
    return choice


async def main(switches=False, compare=None, save_switches=False, *, settings=False, versions=False, units=False):
    switches = switches or versions
    expected = reference(compare) if compare else None
    provider = load_provider()
    reader = None
    if units:
        reader = RearSettingsCheck(provider)
    elif settings:
        reader = SettingsCheck(provider)
    elif versions:
        reader = LeverCheck(provider)
    elif switches:
        reader = ButtonCheck(provider, require_slots=save_switches or expected is not None)
    choice = await select_bike()
    passkey = ask_owner(
        choice.name, switches=switches, save_switches=save_switches, settings=settings, units=units
    )
    if passkey is None:
        raise CheckError("Cancelled before connecting.")
    print("Checking login once. Accept any pairing request only for your bike.", flush=True)
    result = await check(choice, provider, passkey, switches=reader)
    if settings or units:
        print("Bluetooth disconnected. Provisional settings")
        for name, value in sorted(result.items()):
            print(f"{name} · {value}")
        if "Battery 26 10" in result or "Battery 26 40" in result:
            print("Battery tags are raw values. Use the standard Bluetooth reading for charge.")
        if units:
            for name in reader.missing:
                print(f"{name} · No recognized value")
        else:
            for name in sorted(reader.conflicts):
                print(f"{name} · Conflicting readings omitted")
        source = "Di2 unit replies" if units else "Di2 settings"
        stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        try:
            path = save(Path("data"), result, stamp[:10], captured_at=stamp, source=source)
        except OSError:
            raise CheckError("Disconnected. Could not save the settings.") from None
        print("Partial reading saved in", path)
    elif switches:
        print("Bluetooth disconnected. Live paddle functions in Cyclist’s X/Y order")
        for side, codes in zip(("Left", "Right"), result, strict=True):
            for button, code in zip("XY", codes, strict=True):
                print(f"{side} {button} · {LABELS.get(code, 'Unknown')} ({code})")
        if save_switches:
            try:
                print("Live functions saved in", save_paddles(Path("data"), result))
            except OSError:
                raise CheckError("Disconnected. Could not save the live reading.") from None
        if expected:
            compare_switches(expected, result)
    else:
        print("Both login steps accepted. Disconnected. No settings requested.")


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--settings", action="store_true", help="Pause shifting and save recognized setup readings")
    mode.add_argument("--unit-settings", action="store_true", help="Request eight rear derailleur readings")
    mode.add_argument("--lever-versions", action="store_true", help="Check both ST-R7170 versions and functions")
    mode.add_argument("--switches", action="store_true", help="Pause shifting to read both levers")
    parser.add_argument("--compare", type=Path, help="Compare detected levers with a local Cyclist JSON file")
    parser.add_argument("--save-switches", action="store_true", help="Save four live functions locally after disconnect")
    args = parser.parse_args()
    if (args.compare or args.save_switches) and not (args.switches or args.lever_versions):
        parser.error("--compare and --save-switches require --switches or --lever-versions")
    logging.disable(logging.CRITICAL)
    try:
        with owner_session():
            asyncio.run(main(args.switches, args.compare, args.save_switches, settings=args.settings,
                             versions=args.lever_versions, units=args.unit_settings))
    except CheckError as error:
        sys.exit(str(error))
    except TimeoutError:
        sys.exit("Check timed out. No retry.")
    except (KeyboardInterrupt, asyncio.CancelledError):
        sys.exit("Cancelled.")
    except Exception:
        sys.exit("Check failed. Verify Bluetooth and pairing on the Mac.")
    finally:
        print("Check normal shifting before riding.")

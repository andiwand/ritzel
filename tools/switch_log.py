"""Read one owner's unfragmented switch trial from an Android btsnoop file offline."""

from struct import pack, unpack

HEADER = b"btsnoop\0" + pack(">II", 1, 1002)  # Version 1, HCI UART (1002).
REQUEST = bytes.fromhex("00 13 41 20")
PRESS = bytes.fromhex("33 41 18")
REPLY = bytes.fromhex("33 41 22")


def switch_events(stream):
    if stream.read(16) != HEADER:
        raise ValueError
    rows = []
    connection = None
    handles = {}
    while header := stream.read(24):
        if len(header) != 24:
            raise ValueError
        original, size, flags, drops, stamp = unpack(">IIIIQ", header)
        if drops or size > 65536 or original != size:
            raise ValueError
        packet = stream.read(size)
        if len(packet) != size:
            raise ValueError
        if size < 12 or packet[0] != 2:
            continue
        link, acl_size, length, channel = unpack("<HHHH", packet[1:9])
        if ((link >> 12) & 3) == 1 or channel != 4:
            continue
        opcode, handle, value = packet[9], packet[10:12], packet[12:]
        incoming = bool(flags & 1)
        if not incoming and opcode in (0x12, 0x52):
            prefixes = ((REQUEST, "request"),)
        elif incoming and opcode in (0x1B, 0x1D):
            prefixes = ((PRESS, "paddles"), (REPLY, "version"))
        else:
            continue
        kind = next((name for prefix, name in prefixes if value.startswith(prefix)), None)
        if not kind:
            # A truncated prefix on an identified handle could hide an extra write or response.
            if (connection == (link & 0xFFF) and handles.get(incoming) == handle and
                    any(prefix.startswith(value) for prefix, _ in prefixes)):
                raise ValueError
            continue
        if acl_size != size - 5 or length != size - 9:
            raise ValueError
        expected = 11 if kind == "request" and value[6:7] == b"\x11" else 10
        if len(value) != expected:
            raise ValueError
        if connection is None:
            connection = link & 0xFFF
            start = stamp
        if (connection != (link & 0xFFF) or handles.setdefault(incoming, handle) != handle or
                len(rows) >= 64):
            raise ValueError
        rows.append({"us": stamp - start, "kind": kind, "value": value.hex()})
    return rows

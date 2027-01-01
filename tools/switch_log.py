"""Read one owner's unfragmented switch trial from an Android btsnoop file offline."""

from struct import pack, unpack

HEADER = b"btsnoop\0" + pack(">II", 1, 1002)  # Version 1, HCI UART (1002).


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
        if ((link >> 12) & 3) == 1 or channel != 4 or acl_size != size - 5 or length != size - 9:
            continue
        opcode, handle, value = packet[9], packet[10:12], packet[12:]
        incoming = bool(flags & 1)
        if not incoming and opcode in (0x12, 0x52) and value.startswith(b"\x00\x13\x41\x20"):
            kind = "request"
        elif incoming and opcode in (0x1B, 0x1D) and value.startswith(b"\x33\x41\x18"):
            kind = "paddles"
        elif incoming and opcode in (0x1B, 0x1D) and value.startswith(b"\x33\x41\x22"):
            kind = "version"
        else:
            continue
        if connection is None:
            connection = link & 0xFFF
            start = stamp
        if (connection != (link & 0xFFF) or handles.setdefault(incoming, handle) != handle or
                len(rows) >= 64 or len(value) not in (10, 11)):
            raise ValueError
        rows.append({"us": stamp - start, "kind": kind, "value": value.hex()})
    return rows

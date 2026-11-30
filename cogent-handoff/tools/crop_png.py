"""Minimal PNG cropper: no PIL on this machine, and sips' crop offset landed
off-target. Decodes IDAT, unfilters to raw RGBA rows, takes a box, re-encodes."""
import sys, zlib, struct

def chunks(b):
    i = 8
    while i < len(b):
        ln = struct.unpack('>I', b[i:i+4])[0]
        typ = b[i+4:i+8]
        yield typ, b[i+8:i+8+ln]
        i += 8 + ln + 4

def crop(src, dst, x0, y0, cw, ch):
    b = open(src, 'rb').read()
    idat = b''
    for typ, data in chunks(b):
        if typ == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', data[:10])
            assert depth == 8, depth
            assert ctype in (2, 6), ctype
            nch = 3 if ctype == 2 else 4
        elif typ == b'IDAT':
            idat += data
    raw = zlib.decompress(idat)
    stride = w * nch
    rows, prev, pos = [], bytearray(stride), 0
    for _ in range(h):
        f = raw[pos]; pos += 1
        line = bytearray(raw[pos:pos+stride]); pos += stride
        if f == 1:
            for i in range(nch, stride): line[i] = (line[i] + line[i-nch]) & 255
        elif f == 2:
            for i in range(stride): line[i] = (line[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride):
                a = line[i-nch] if i >= nch else 0
                line[i] = (line[i] + ((a + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = line[i-nch] if i >= nch else 0
                c = prev[i-nch] if i >= nch else 0
                p = a + prev[i] - c
                pa, pb, pc = abs(p-a), abs(p-prev[i]), abs(p-c)
                pr = a if (pa <= pb and pa <= pc) else (prev[i] if pb <= pc else c)
                line[i] = (line[i] + pr) & 255
        rows.append(line); prev = line
    out = bytearray()
    for y in range(y0, y0+ch):
        out.append(0)
        out += rows[y][x0*nch:(x0+cw)*nch]
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xFFFFFFFF)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', cw, ch, 8, ctype, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(out), 9))
    png += chunk(b'IEND', b'')
    open(dst, 'wb').write(png)
    print('wrote', dst, cw, 'x', ch, len(png), 'bytes')

if __name__ == '__main__':
    a = sys.argv
    crop(a[1], a[2], int(a[3]), int(a[4]), int(a[5]), int(a[6]))

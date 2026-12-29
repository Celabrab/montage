# Aligne les seuils du filtre de bruit sur ceux du programme officiel deep-filter (-15, 35, 35 dB).
# Avec les seuils d'origine du paquet (-10, 30, 20), les voix nettes perdent jusqu'à 10 dB.
import struct,sys
b=bytearray(open(sys.argv[1],'rb').read())
def sleb(v):
    o=bytearray()
    while 1:
        c=v&127;v>>=7
        if (v==0 and not c&64)or(v==-1 and c&64):o.append(c);return bytes(o)
        o.append(c|128)
I=lambda x:b'\x41'+sleb(struct.unpack('<i',struct.pack('<f',x))[0])
Q=lambda x,y:b'\x42'+sleb(struct.unpack('<q',struct.pack('<ff',x,y))[0])
for a,n in((I(20),I(35)),(Q(-10,30),Q(-15,35))):
    assert len(a)==len(n) and b.count(a)==2;b=b.replace(a,n)
open(sys.argv[2],'wb').write(b)

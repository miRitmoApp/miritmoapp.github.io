# Saca de Overture Maps los comercios de un país, para fabricar la lista de lugares de Ritmo.
#   pip install pyarrow
#   python tools/lugares.py ES 2026-12-16.0 tabla.tsv
# Los archivos de Overture tienen el mundo entero (13 GB), pero van ordenados por zonas: mirando el índice de cada uno
# se leen solo los trozos que tocan el país, y de ellos solo las columnas del nombre, la categoría y la ciudad.
# Cada línea de la tabla: nombre, categoría de Overture con su rama («food_and_drink>restaurant>pizza_restaurant»), ciudad
# y confianza (0 a 1), separados por tabuladores.
import io, re, sys, urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import pyarrow.parquet as pq

HOST = 'https://overturemaps-us-west-2.s3.amazonaws.com/'
# Recuadros (oeste, sur, este, norte) que cubren cada país; después se filtra por el país de la dirección
BOXES = {'ES': [(-9.5, 35.8, 4.5, 43.9), (-18.3, 27.5, -13.3, 29.5)]}


def fetch(url, first, last):
    for _ in range(5):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'Range': f'bytes={first}-{last}'}), timeout=90).read()
        except Exception as e:
            err = e
    raise err


class Remote(io.RawIOBase):
    """Un archivo de internet que se lee por trozos, como si estuviera en el disco."""
    def __init__(self, url):
        self.url, self.at, self.parts = url, 0, []
        self.size = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60).headers['Content-Length'])
        self.read_bytes = 0

    def readable(self): return True
    def seekable(self): return True
    def tell(self): return self.at

    def seek(self, n, whence=0):
        self.at = n if whence == 0 else self.at + n if whence == 1 else self.size + n
        return self.at

    def preload(self, first, last):
        self.parts.append((first, fetch(self.url, first, last - 1)))

    def read(self, n=-1):
        n = self.size - self.at if n is None or n < 0 else min(n, self.size - self.at)
        if n <= 0: return b''
        for first, data in self.parts:
            if first <= self.at and self.at + n <= first + len(data):
                out = data[self.at - first:self.at - first + n]
                break
        else:
            out = fetch(self.url, self.at, self.at + n - 1)
        self.read_bytes += n
        self.at += n
        return out


def groups_in(meta, boxes):
    """Los trozos del archivo cuyo recuadro toca el país."""
    index = {meta.schema.column(i).path: i for i in range(meta.num_columns)}
    side = lambda g, name: g.column(index[f'bbox.{name}']).statistics
    out = []
    for i in range(meta.num_row_groups):
        g = meta.row_group(i)
        x0, x1, y0, y1 = (side(g, n) for n in ('xmin', 'xmax', 'ymin', 'ymax'))
        if any(x0.min <= e and x1.max >= w and y0.min <= n and y1.max >= s for w, s, e, n in boxes): out.append(i)
    return out


COLUMNS = ['names.primary', 'taxonomy.hierarchy.list.element', 'basic_category', 'confidence', 'addresses.list.element.country', 'addresses.list.element.locality', 'bbox.xmin', 'bbox.ymin']


def table(job):
    """Baja un trozo y devuelve sus comercios, una línea cada uno."""
    url, tail, g, country = job
    f = Remote(url); f.parts.append(tail)
    p = pq.ParquetFile(f); rg = p.metadata.row_group(g)
    index = {p.metadata.schema.column(i).path: i for i in range(p.metadata.num_columns)}
    cols, size = [c for c in COLUMNS if c in index], 0
    for c in cols:
        m = rg.column(index[c]); first = min(x for x in (m.dictionary_page_offset, m.data_page_offset) if x)
        f.preload(first, first + m.total_compressed_size); size += m.total_compressed_size
    clean, lines = lambda x: re.sub(r'\s+', ' ', x or '').strip(), []
    for r in p.read_row_group(g, columns=cols).to_pylist():
        x, y = r['bbox']['xmin'], r['bbox']['ymin']
        if not any(w <= x <= e and s <= y <= n for w, s, e, n in BOXES[country]): continue
        where = [a for a in (r.get('addresses') or []) if a]
        if where and not any(a.get('country') == country for a in where): continue
        name = clean((r.get('names') or {}).get('primary'))
        if not name: continue
        cat = '>'.join((r.get('taxonomy') or {}).get('hierarchy') or []) or r.get('basic_category') or ''
        town = clean(next((a.get('locality') for a in where if a.get('locality')), ''))
        lines.append(f"{name}\t{cat}\t{town}\t{r.get('confidence') or 0:.2f}\n")
    return lines, size


def main(country, release, to):
    listing = urllib.request.urlopen(f'{HOST}?list-type=2&prefix=release/{release}/theme=places/type=place/', timeout=60).read().decode()
    keys = re.findall(r'<Key>([^<]+\.parquet)</Key>', listing)

    def look(k):
        f = Remote(HOST + k)
        f.preload(f.size - (1 << 20), f.size)  # el índice va al final
        return [(f.url, f.parts[0], g, country) for g in groups_in(pq.ParquetFile(f).metadata, BOXES[country])]

    with ThreadPoolExecutor(8) as ex: jobs = [j for js in ex.map(look, keys) for j in js]
    print(f'{len(keys)} archivos; tocan {country} {len(jobs)} trozos', flush=True)
    rows = total = 0
    with open(to, 'w', encoding='utf8') as out, ProcessPoolExecutor(6) as ex:
        for lines, size in ex.map(table, jobs):
            out.writelines(lines); rows += len(lines); total += size
    print(f'{rows} comercios en {to}; bajados {total / 1e6:.0f} MB', flush=True)


if __name__ == '__main__': main(*sys.argv[1:4])

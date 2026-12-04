import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {resolve} from 'node:path';

const root=import.meta.dirname;
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));

for(const [file,city] of [['claremont-lincoln','Claremont, CA'],['excelsior','Albany, NY']]){
  test(`${file} landing uses the static city-map fallback with an OpenStreetMap credit`,async()=>{
    const data=await read(`content/school-landing/${file}.json`);
    assert.equal(data.campusPhoto,undefined,'No photo is expected here; a licensed photo would replace the map.');
    const m=data.cityMap;
    assert.ok(m,'cityMap is set');
    assert.ok(Number.isFinite(m.lat)&&Number.isFinite(m.lon),'coordinates are set');
    assert.match(m.caption,new RegExp('Headquarters, '+city));
    assert.match(m.caption,/online/i,'caption says the programs are online');
    assert.match(m.alt,/map/i);
    for(const src of [m.src,...m.srcset.split(',').map(s=>s.trim().split(/\s+/)[0])]){
      const info=await stat(resolve(root,'content/school-landing/photos',src.split('/').pop()));
      assert.ok(info.size<70*1024,src+' stays small ('+info.size+' bytes)');
    }
    const html=await readFile(resolve(root,'dist/schools',data.slug,'index.html'),'utf8');
    const figure=/<figure class="sl-hero-photo sl-hero-map">.*?<\/figure>/s.exec(html)?.[0];
    assert.ok(figure,'map figure is rendered in the header-photo slot');
    assert.match(figure,new RegExp(`width="${m.width}" height="${m.height}"`),'explicit dimensions');
    assert.match(figure,/srcset=/);
    assert.match(figure,/<a href="https:\/\/www\.openstreetmap\.org\/copyright"[^>]*>© OpenStreetMap contributors<\/a>/);
    assert.doesNotMatch(html,/<iframe|tile\.openstreetmap|maps\.google|api\.mapbox/i,'no live map embed');
  });
}

test('a campus photo still wins over a city map',async()=>{
  const csu=await read('content/school-landing/csu-global.json');
  assert.ok(csu.campusPhoto,'CSU Global keeps its photo');
  const html=await readFile(resolve(root,'dist/schools',csu.slug,'index.html'),'utf8');
  assert.match(html,/csu-global-denver\.webp/);
  assert.doesNotMatch(html,/sl-hero-map/);
});

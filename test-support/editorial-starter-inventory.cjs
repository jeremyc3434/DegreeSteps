/* The six released starter records are frozen. New outline identities come
 * from their reviewed definitions, rather than another manually edited roster. */
const fs=require('node:fs'),path=require('node:path');
const releasedStarterHashes=Object.freeze({
 'seed-uiu-business-campus-120':'445ecb9d831e78bccaef4e9d9aca626b86d094a5d07987b7b13179479707ac42',
 'seed-cumberlands-business-campus':'3601319a36a9b8e9f32bb10c185e74fd8d24b4137bcfb15ac7f0b87d0f9be6ae',
 'seed-liberty-accounting-aa-online':'867a316055371147e1dc7c17ffddcd0bfd5ae182bbe970287a46bb0e8bba3ef0',
 'seed-liberty-apologetics-aa-online':'27de36eed91e215a9be29a7e6301558afb0e83c416ca2dbc8308ef901f2e6228',
 'seed-liberty-religion-aa-online':'e7d234f31317d933a6d2885b222798c2fa6edc1aa0c409007b5162dfdd6324c7',
 'seed-tesu-international-business':'acbcb4fa65ecb0e7e4e35053a928b4e4ba4cb9b6262b3dd9c33a281e8d762b75'
});
function currentStarterIds(){
 const directory=path.resolve(__dirname,'../content/plan-starter-manifests');
 const added=fs.existsSync(directory)?fs.readdirSync(directory).filter(file=>file.endsWith('.json')).sort().map(file=>JSON.parse(fs.readFileSync(path.join(directory,file),'utf8')).id):[];
 return [...Object.keys(releasedStarterHashes),...added].sort();
}
module.exports={releasedStarterHashes,currentStarterIds};

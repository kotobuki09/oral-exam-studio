/* Minimal XLSX reader/writer: UTF-8 OOXML, ZIP entries, no formulas or third-party runtime. */
const enc=new TextEncoder();
const dec=new TextDecoder();
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function crc32(bytes){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function zip(files){const chunks=[],central=[];let offset=0;for(const [name,text]of Object.entries(files)){
 const n=enc.encode(name),b=enc.encode(text),crc=crc32(b),head=new Uint8Array(30+n.length),v=new DataView(head.buffer);
 v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint32(14,crc,true);v.setUint32(18,b.length,true);v.setUint32(22,b.length,true);v.setUint16(26,n.length,true);head.set(n,30);
 chunks.push(head,b);const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint32(16,crc,true);cv.setUint32(20,b.length,true);cv.setUint32(24,b.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);central.push(c);offset+=head.length+b.length;
 }const size=central.reduce((n,b)=>n+b.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);const all=[...chunks,...central,end],result=new Uint8Array(all.reduce((n,b)=>n+b.length,0));let p=0;for(const b of all){result.set(b,p);p+=b.length;}return result;}
function col(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
export function xlsxBytes(rows){
 const rowXML=rows.map((row,i)=>`<row r="${i+1}" ht="${i===0?30:42}" customHeight="1">${row.map((v,j)=>typeof v==='number'&&Number.isFinite(v)?`<c r="${col(j)}${i+1}" s="${i===0?1:2}"><v>${v}</v></c>`:`<c r="${col(j)}${i+1}" t="inlineStr" s="${i===0?1:2}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`).join('')}</row>`).join('');
 const start='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 return zip({
 '[Content_Types].xml':start+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':start+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':start+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Grades" sheetId="1" r:id="rId1"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':start+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':start+'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF142F46"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF123654"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':start+`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="25" customWidth="1"/><col min="3" max="3" width="18" customWidth="1"/><col min="4" max="4" width="27" customWidth="1"/><col min="5" max="13" width="16" customWidth="1"/><col min="14" max="14" width="60" customWidth="1"/><col min="15" max="15" width="28" customWidth="1"/></cols><sheetData>${rowXML}</sheetData><autoFilter ref="A1:${col(rows[0].length-1)}${rows.length}"/></worksheet>`
 });
}
const unxml=s=>String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(m,g)=>{
 const k=g.toLowerCase();
 if(k==='amp')return '&';if(k==='lt')return '<';if(k==='gt')return '>';if(k==='quot')return '"';if(k==='apos')return "'";
 const n=k[1]==='x'?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
 return Number.isFinite(n)?String.fromCodePoint(n):m;
});
function zipIndex(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){if(view.getUint32(i,true)===0x06054b50){end=i;break;}}
 if(end<0)throw new Error('Tệp XLSX không phải gói ZIP hợp lệ.');
 const count=view.getUint16(end+10,true),files=new Map();let p=view.getUint32(end+16,true);
 for(let i=0;i<count;i++){
  if(view.getUint32(p,true)!==0x02014b50)throw new Error('Danh mục ZIP của tệp XLSX bị hỏng.');
  const method=view.getUint16(p+10,true),size=view.getUint32(p+20,true),nameLen=view.getUint16(p+28,true),extraLen=view.getUint16(p+30,true),commentLen=view.getUint16(p+32,true),offset=view.getUint32(p+42,true);
  files.set(dec.decode(bytes.subarray(p+46,p+46+nameLen)),{method,size,offset});
  p+=46+nameLen+extraLen+commentLen;
 }
 return files;
}
async function zipEntry(bytes,files,name){
 const entry=files.get(name);if(!entry)return null;
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(view.getUint32(entry.offset,true)!==0x04034b50)throw new Error('Đầu mục ZIP của tệp XLSX bị hỏng.');
 const nameLen=view.getUint16(entry.offset+26,true),extraLen=view.getUint16(entry.offset+28,true),start=entry.offset+30+nameLen+extraLen;
 const raw=bytes.subarray(start,start+entry.size);
 if(entry.method===0)return raw;
 if(entry.method!==8)throw new Error('Tệp XLSX dùng kiểu nén chưa hỗ trợ.');
 if(typeof DecompressionStream!=='function')throw new Error('Trình duyệt này chưa đọc được .xlsx. Hãy lưu tệp thành .csv hoặc dùng Chrome/Edge mới.');
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}
function sharedStrings(text){
 const out=[];
 for(const block of text.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)){
  let value='';for(const t of block[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))value+=unxml(t[1]);
  out.push(value);
 }
 return out;
}
function columnIndex(ref){
 const letters=/^([A-Z]+)/i.exec(ref||'');if(!letters)return -1;
 let n=0;for(const ch of letters[1].toUpperCase())n=n*26+ch.charCodeAt(0)-64;
 return n-1;
}
function parseSheet(text,strings){
 const rows=[];
 for(const row of text.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
  const cells=[];let next=0;
  for(const cell of (row[2]||'').matchAll(/<c\b[^>]*?\/>|<c\b[^>]*?>[\s\S]*?<\/c>/g)){
   const token=cell[0],selfClosing=token.endsWith('/>');
   const attrs=token.slice(2,selfClosing?token.length-2:token.indexOf('>'));
   const type=/\bt="([^"]*)"/.exec(attrs)?.[1]||'';
   const body=selfClosing?'':token.slice(token.indexOf('>')+1,-4);
   const ref=/\br="([^"]*)"/.exec(attrs)?.[1]||'';
   const at=ref?columnIndex(ref):-1,colAt=at>=0?at:next;next=colAt+1;
   const v=body?/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1]:undefined;
   let value='';
   if(type==='inlineStr'){const ts=[...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];value=ts.length?ts.map(t=>unxml(t[1])).join(''):v===undefined?'':unxml(v);}
   else if(type==='s')value=v===undefined?'':strings[Number(v)]??'';
   else if(type==='b')value=v===undefined?'':String(v)==='1'?'TRUE':'FALSE';
   else if(type==='e')value='';
   else if(v!==undefined)value=unxml(v);
   cells[colAt]=value;
  }
  if(cells.some(v=>String(v??'').trim()))rows.push(Array.from(cells,v=>String(v??'')));
 }
 return rows;
}
/** Read the first worksheet of an .xlsx file as rows of text, preserving leading zeros. */
export async function readXlsxRows(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
 if(bytes.length>=4&&bytes[0]===0xd0&&bytes[1]===0xcf&&bytes[2]===0x11&&bytes[3]===0xe0)throw new Error('Tệp .xls cũ chưa hỗ trợ. Mở bằng Excel rồi lưu lại thành .xlsx hoặc .csv.');
 const files=zipIndex(bytes);
 const workbook=await zipEntry(bytes,files,'xl/workbook.xml'),rels=await zipEntry(bytes,files,'xl/_rels/workbook.xml.rels');
 let sheet=null;
 if(workbook&&rels){
  const rid=/<sheet\b[^>]*\br:id="([^"]+)"/.exec(dec.decode(workbook))?.[1];
  if(rid){
   const relText=dec.decode(rels),rel=new RegExp(`<Relationship\\b[^>]*\\bId="${rid}"[^>]*\\bTarget="([^"]+)"`).exec(relText)||new RegExp(`<Relationship\\b[^>]*\\bTarget="([^"]+)"[^>]*\\bId="${rid}"`).exec(relText);
   if(rel){const target=rel[1];sheet=target.startsWith('/')?target.slice(1):target.startsWith('xl/')?target:`xl/${target}`;}
  }
 }
 if(!sheet||!files.has(sheet))sheet=[...files.keys()].sort().find(n=>/^xl\/worksheets\/sheet\d+\.xml$/i.test(n));
 if(!sheet)throw new Error('Không tìm thấy trang tính trong tệp XLSX.');
 const sheetBytes=await zipEntry(bytes,files,sheet);
 const stringBytes=await zipEntry(bytes,files,'xl/sharedStrings.xml');
 const rows=parseSheet(dec.decode(sheetBytes),stringBytes?sharedStrings(dec.decode(stringBytes)):[]);
 if(!rows.length)throw new Error('Trang tính XLSX không có dữ liệu.');
 return rows;
}
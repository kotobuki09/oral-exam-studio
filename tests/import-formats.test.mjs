import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import * as C from '../app/core.js';
import {readXlsxRows} from '../app/xlsx.js';

function zip(files){
 const locals=[],centrals=[];let offset=0;
 for(const [name,text] of Object.entries(files)){
  const data=Buffer.from(text),comp=deflateRawSync(data),n=Buffer.from(name);
  const local=Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(8,8);
  local.writeUInt32LE(comp.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(n.length,26);
  const central=Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x0800,8);central.writeUInt16LE(8,10);
  central.writeUInt32LE(comp.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(n.length,28);central.writeUInt32LE(offset,42);
  locals.push(local,n,comp);centrals.push(central,n);offset+=local.length+n.length+comp.length;
 }
 const cdSize=centrals.reduce((n,b)=>n+b.length,0),end=Buffer.alloc(22);
 end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);
 end.writeUInt32LE(cdSize,12);end.writeUInt32LE(offset,16);
 return new Uint8Array(Buffer.concat([...locals,...centrals,end]));
}
const head='<?xml version="1.0" encoding="UTF-8"?>';
const inline=(ref,value)=>`<c r="${ref}" t="inlineStr"><is><t>${value}</t></is></c>`;
function gradesXlsx(){
 const headers=['Semester','Grade ID','Enrollment ID','Student','Student Code','Student Name','Student Date of Birth','Gender','Course','Course Class'];
 const headerXML=headers.map((v,i)=>`<c r="${String.fromCharCode(65+i)}1" t="s"><v>${i}</v></c>`).join('');
 const row2=['Sem261','4100000000000000001','4100000000000000002','00012345 - NGUYỄN VĂN AN','00012345','NGUYỄN VĂN AN',null,null,'DEMO','DEMO/CLASS-A']
  .map((v,i)=>v===null?'':i===4?inline(`E2`,v):i===8?'<c r="I2" t="s"><v>10</v></c>':inline(`${String.fromCharCode(65+i)}2`,v)).join('');
 const row3=['Sem261','4100000000000000003','4100000000000000004','00067890 - TRẦN THỊ BÌNH','00067890','TRẦN THỊ BÌNH',39329,null,'DEMO','DEMO/CLASS-A']
  .map((v,i)=>v===null?'':i===4?inline('E3',v):i===6?'<c r="G3" t="n"><v>38662.0</v></c>':i===8?'<c r="I3" t="s"><v>10</v></c>':inline(`${String.fromCharCode(65+i)}3`,v)).join('');
 return zip({
  '[Content_Types].xml':head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  'xl/workbook.xml':head+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Grades" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':head+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/sharedStrings.xml':head+`<sst count="11" uniqueCount="11">${[...headers,'DEMO','DEMO/CLASS-A'].map(v=>`<si><t>${v}</t></si>`).join('')}</sst>`,
  'xl/worksheets/sheet1.xml':head+`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1">${headerXML}</row><row r="2">${row2}</row><row r="3">${row3}</row></sheetData></worksheet>`
 });
}
test('XLSX roster: deflated ZIP, shared strings, inline strings and numeric cells are read as text',async()=>{
 const rows=await readXlsxRows(gradesXlsx());
 assert.equal(rows.length,3);
 assert.equal(rows[0][4],'Student Code');
 assert.equal(rows[1][4],'00012345');
 assert.equal(rows[1][9],'DEMO/CLASS-A');
 assert.equal(rows[2][6],'38662.0');
 assert.equal(rows[1][6],'');
 const p=C.parseStudentsRows(rows);
 assert.equal(p.format,'grades-lecturer');
 assert.deepEqual(p.students,[
  {student_id:'00012345',full_name:'NGUYỄN VĂN AN',class_name:'DEMO/CLASS-A'},
  {student_id:'00067890',full_name:'TRẦN THỊ BÌNH',class_name:'DEMO/CLASS-A'}
 ]);
 assert.equal(p.errors.length,0);
});
test('Legacy binary .xls is rejected with a conversion hint',async()=>{
 await assert.rejects(()=>readXlsxRows(new Uint8Array([0xd0,0xcf,0x11,0xe0,0,0,0,0])),/\.xlsx hoặc \.csv/);
});
test('Question template imports cleanly through both CSV and spreadsheet rows',async()=>{
 const rows=C.questionTemplateRows();
 assert.deepEqual(rows[0],C.QUESTION_TEMPLATE_HEADERS);
 assert.equal(rows.length,3);
 const fromRows=C.parseBankRows(rows,'template.xlsx');
 assert.equal(fromRows.errors.length,0);
 assert.deepEqual(fromRows.questions.map(q=>q.question_group),['A','B']);
 assert.equal(fromRows.questions[0].rubric.length,3);
 assert.equal(fromRows.questions[0].review_status,'DRAFT');
 const fromCSV=C.parseBank(C.toCSV(rows),'template.csv');
 assert.equal(fromCSV.errors.length,0);
 assert.equal(fromCSV.questions[1].time_limit_seconds,120);
});
test('Import wiring accepts .xlsx for rosters and questions and exposes the template',()=>{
 const js=readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
 assert(js.includes("pickFile('.csv,.xlsx'"));
 assert(js.includes("pickFile('.json,.csv,.xlsx'"));
 assert(js.includes('C.parseBankRows(await spreadsheetRows(file)'));
 assert(js.includes("btn('Tải mẫu nhập','question-template')"));
 assert(js.includes("act==='question-template-xlsx'"));
});

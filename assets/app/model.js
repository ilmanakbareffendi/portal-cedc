(function(root, build){
  const api=build();
  if(typeof module!=="undefined") module.exports=api;
  else root.CEDC=api;
})(globalThis,function(){
  "use strict";
  const units=["CARU","IRU","IIU","LAU","TEU","QAU","CEDC"];
  const label={CARU:"CARU",IRU:"Relasi Industri (IRU)",IIU:"Industry Immersion (IIU)",LAU:"Linkage and Alignment (LAU)",TEU:"Training and Entrepreneurship (TEU)",QAU:"Quality Assurance (QAU)",CEDC:"Kepala CEDC (CEDC)"};
  const getKJ=()=>typeof module!=="undefined"?require("../../sheets/kegiatan_jenis.js"):globalThis.CEDC_KEGIATAN_JENIS;
  const getBUK=()=>typeof module!=="undefined"?require("../../sheets/bukti.js"):globalThis.CEDC_BUKTI;
  const methods={COUNT:"Jumlah kegiatan terlaksana",SUM:"Jumlah nilai per kegiatan",MANUAL:"Angka manual bulanan",STAGE:"Tahap / luaran"};
  const catalogs={
    CARU:[{name:"Campus Hiring",hints:/hiring|rekrutmen/i,example:"Apakah perusahaan ini hanya membedakan pelaksanaan, atau kegiatan punya tujuan dan luaran sendiri?",defs:[["Pelaksanaan hiring","kegiatan","COUNT"],["Peserta hadir","kehadiran","SUM"]]},{name:"Konsultasi Karir",hints:/konsultasi|konseling/i,example:"Apakah ini sesi konsultasi karir atau pelatihan dengan luaran tersendiri?",defs:[["Sesi konsultasi","sesi","COUNT"],["Kehadiran dalam sesi","kehadiran","SUM"]]}],
    IRU:[{name:"Kunjungan Industri",hints:/kunjung|mitra|industri|audiensi/i,example:"Apakah ini kunjungan dengan luaran tersendiri, atau bagian dari penjajakan kemitraan yang sama?",defs:[["Kunjungan terlaksana","kunjungan","COUNT"],["Mitra berbeda terverifikasi","mitra","MANUAL"]]}],
    IIU:[{name:"Penyusunan SOP Magang",hints:/sop|prosedur/i,example:"Apakah luaran yang dicatat berupa rancangan SOP, uji coba, atau pengesahan?",defs:[["Tahap SOP","tahap","STAGE"]]},{name:"Pemetaan Lokasi Magang",hints:/lokasi|magang/i,example:"Apakah lokasi hanya terpetakan atau sudah terverifikasi siap menerima peserta?",defs:[["Lokasi terverifikasi","lokasi","MANUAL"]]}],
    LAU:[{name:"Pemetaan Kebutuhan Karir",hints:/pemetaan|audiensi|industri/i,example:"Apakah targetnya audiensi atau profil kebutuhan industri yang selesai disusun?",defs:[["Audiensi terlaksana","audiensi","COUNT"],["Profil kebutuhan selesai","profil","MANUAL"]]}]
  };
  const suggestions=(unit,name="")=>{const items=catalogs[unit]||[];return items.find(x=>x.hints.test(name))||items[0]||null;};
  const normalize=s=>String(s||"").trim().toLowerCase().replace(/\s+/g," ");
  const text=(v,n=250)=>String(v??"").trim().slice(0,n);
  const numeric=v=>{
    if(v===null||v===undefined||String(v).trim()==="") return null;
    const num=Number(v);
    if(!Number.isFinite(num)||num<0) throw new Error("Masukkan angka nol atau lebih.");
    return num;
  };
  const initial=()=>{
    const programs=Object.entries(catalogs).flatMap(([unit,items])=>items.map((x,i)=>{
      const id=unit+"-p"+i;
      return {id,unit,name:x.name,goal:"Data contoh untuk latihan.",indicators:x.defs.map(([name,measure,method],n)=>({id:id+"-i"+n,name,measure,method,definition:""}))};
    }));
    const activity=(id,title,unit,kind,program,day,extra={})=>({id,eventKey:"demo-"+id,title,unit,kind,program,day,start:"09:00",end:"10:00",location:"",notes:"",guests:[],meet:"none",status:"scheduled",published:true,invitesSent:false,source:"portal",actual:"",results:{},...extra});
    return {v:1,programs,activities:[
      activity("demo-bca","Campus Hiring BCA","CARU","report","CARU-p0","2026-08-28",{status:"done",actual:"2026-08-28",results:{"CARU-p0-i1":45},meet:"ready",guests:["IRU"],invitesSent:true}),
      activity("demo-sosro","Campus Hiring Sosro","CARU","report","CARU-p0","2026-08-29",{status:"done",actual:"2026-08-29"}),
      activity("demo-geser","Campus Hiring lintas bulan","CARU","report","CARU-p0","2026-08-31",{status:"done",actual:"2026-09-01",results:{"CARU-p0-i1":25}}),
      activity("demo-rapat","Rapat koordinasi CEDC","IRU","agenda","","2026-08-24",{location:"Ruang rapat",meet:"ready"}),
      activity("demo-antre","Simulasi Interview Mitra","CARU","report","","2026-08-25"),
      activity("demo-draf","Audiensi perusahaan mitra","IRU","draft","","2026-08-26",{published:false,source:"calendar",meet:"ready"})
    ],reports:[
      {id:"CARU-p0@2026-08",program:"CARU-p0",unit:"CARU",month:"2026-08",notes:"Data contoh.",values:{"CARU-p0-i0":{target:1},"CARU-p0-i1":{target:70}}},
      {id:"IIU-p0@2026-08",program:"IIU-p0",unit:"IIU",month:"2026-08",notes:"Data contoh tanpa agenda.",values:{"IIU-p0-i0":{stage:"Draf SOP selesai"}}}
    ]};
  };
  const writable=(unit,obj)=>{if(!units.includes(unit)||!obj||obj.unit!==unit) throw new Error("Hanya PIC unit pemilik yang bisa mengubah catatan ini.");};
  const publish=(db,unit,id,form)=>{
    if(!units.includes(unit)) throw new Error("Peran ini hanya dapat membaca.");
    const prior=db.activities.find(a=>a.id===id);
    if(prior){writable(unit,prior); return prior;}
    if(!text(form.title)||!/^\d{4}-\d{2}-\d{2}$/.test(form.day)||!/^\d{2}:\d{2}$/.test(form.start)||!/^\d{2}:\d{2}$/.test(form.end)||form.end<=form.start) throw new Error("Isi judul, tanggal, dan jam selesai setelah jam mulai (WIB).");
    const a={id,eventKey:"demo-"+id,title:text(form.title,120),unit,day:form.day,start:form.start,end:form.end,location:text(form.location),notes:text(form.notes,1000),guests:[...new Set(form.guests||[])].filter(g=>units.includes(g)&&g!==unit),kind:"agenda",program:"",status:"scheduled",source:"portal",actual:"",results:{},meet:form.wantMeet?"pending":"none",published:!form.wantMeet,invitesSent:false};
    if(a.published) a.invitesSent=a.guests.length>0;
    db.activities.push(a);return a;
  };
  const finishMeet=(unit,a,action)=>{
    writable(unit,a);
    if(action==="retry"&&a.meet==="failed") {a.meet="pending";return a;}
    if(action==="fail"&&a.meet==="pending") {a.meet="failed";return a;}
    if((action==="ready"&&a.meet==="pending")||(action==="skip"&&(a.meet==="pending"||a.meet==="failed"))){
      a.meet=action==="ready"?"ready":"none";a.published=true;a.invitesSent=a.guests.length>0;
    }
    return a;
  };
  const importAgenda=(db,unit,data)=>{
    if(!units.includes(unit)) throw new Error("Peran ini hanya dapat membaca.");
    const existing=db.activities.find(a=>a.eventKey===data.eventKey);
    if(existing) return existing;
    const a={...data,unit,source:"calendar",kind:"draft",program:"",published:false,invitesSent:false,status:"scheduled",guests:[],actual:"",results:{},location:"",notes:""};
    db.activities.push(a);return a;
  };
  const classify=(db,unit,a,kind,program="")=>{
    writable(unit,a);
    if(a.kind!=="draft"&&!a.published) throw new Error("Selesaikan penerbitan agenda dulu.");
    if(!["agenda","report"].includes(kind)) throw new Error("Jenis agenda tidak valid.");
    if(program) writable(unit,db.programs.find(p=>p.id===program));
    a.kind=kind;a.program=kind==="report"?program:"";a.published=true;return a;
  };
  const addProgram=(db,unit,id,name,goal,defs,activityType="",pinnedFields=[])=>{
    if(!units.includes(unit)) throw new Error("Peran ini hanya dapat membaca.");
    const title=text(name,110);if(!title) throw new Error("Isi nama program.");
    if(db.programs.some(p=>p.unit===unit&&normalize(p.name)===normalize(title))) throw new Error("Nama program ini sudah ada di unit. Pilih program yang terdaftar.");
    const KJ=getKJ(), actType=text(activityType,30);
    if(actType&&KJ&&!KJ.adalahJenis(actType)) throw new Error("Jenis kegiatan program tidak valid.");
    const pinned=Array.isArray(pinnedFields)?[...new Set(pinnedFields.map(x=>String(x||"").trim()).filter(Boolean))]:[];
    const indicators=defs.map((i,n)=>{
      if(!text(i.name)||!text(i.measure)||!Object.hasOwn(methods,i.method)) throw new Error("Isi nama, metode, dan satuan setiap indikator.");
      return {id:id+"-i"+n,name:text(i.name,90),measure:text(i.measure,40),method:i.method,definition:text(i.definition,350)};
    });
    if(new Set(indicators.map(i=>normalize(i.name))).size!==indicators.length) throw new Error("Nama indikator tidak boleh sama.");
    const p={id,unit,name:title,goal:text(goal,500),activityType:actType,pinnedFields:pinned,indicators};db.programs.push(p);return p;
  };
  const recordResult=(db,unit,a,status,actual,values,extra={})=>{
    writable(unit,a);
    if(!a.published||a.kind!=="report"||!a.program) throw new Error("Hubungkan kegiatan ke program terlebih dahulu.");
    if(!["scheduled","done","cancelled"].includes(status)) throw new Error("Status tidak valid.");
    if(status==="done"&&!/^\d{4}-\d{2}-\d{2}$/.test(actual)) throw new Error("Isi tanggal aktual kegiatan.");
    const p=db.programs.find(p=>p.id===a.program);writable(unit,p);
    const KJ=getKJ(), BUK=getBUK(), ex=extra&&typeof extra==="object"?extra:{};
    const prevStatus=a.status;
    const bukti=ex.bukti===undefined?(Array.isArray(a.bukti)?a.bukti.slice():[]):(Array.isArray(ex.bukti)?ex.bukti.slice():[]);
    const kendala=ex.kendala===undefined?(a.kendala||""):text(ex.kendala,1000);
    const tindakLanjut=ex.tindakLanjut===undefined?(a.tindakLanjut||""):text(ex.tindakLanjut,1000);
    const fakultas=ex.fakultas===undefined?(Array.isArray(a.fakultas)?a.fakultas.slice():[]):(KJ?KJ.normalisasiFakultasList(ex.fakultas):(Array.isArray(ex.fakultas)?ex.fakultas:[]));
    const adaEksternal=ex.adaEksternal===undefined?!!a.adaEksternal:!!ex.adaEksternal;
    let peserta;
    if(ex.peserta===undefined){
      peserta=Array.isArray(a.peserta)?a.peserta.slice():[];
    }else{
      const nonEmpty=(Array.isArray(ex.peserta)?ex.peserta:[]).filter(x=>x&&typeof x==="object").map(x=>({
        id:x.id,
        nama:text(x.nama!==undefined?x.nama:x.full_name,120),
        instansi:text(x.instansi!==undefined?x.instansi:x.institution,150),
        jabatan:text(x.jabatan!==undefined?x.jabatan:x.role_title,100)
      })).filter(x=>x.nama||x.instansi||x.jabatan);
      if(status==="done"){
        nonEmpty.forEach(x=>{if(!x.nama||!x.instansi) throw new Error("Setiap peserta eksternal wajib memiliki nama lengkap dan instansi.");});
        peserta=nonEmpty;
      }else{
        peserta=nonEmpty.filter(x=>x.nama&&x.instansi);
      }
    }
    const actType=p.activityType||(KJ&&KJ.dariKatalog?KJ.dariKatalog(p.id):"")||"";
    if(status==="done"&&(actType==="kunjungan"||adaEksternal===true)&&peserta.length<1){
      throw new Error("Minimal 1 peserta eksternal (nama lengkap dan instansi) wajib diisi sebelum kegiatan ditandai Terlaksana.");
    }
    if(status==="done"&&a.kind==="report"&&a.program&&prevStatus!=="done"&&BUK&&BUK.cekBuktiWajib){
      const cekBukti=BUK.cekBuktiWajib(actType,bukti);
      if(!cekBukti.ok) throw new Error("Bukti kegiatan wajib belum lengkap: "+cekBukti.pesan);
    }
    let extras;
    if(ex.extras===undefined){
      extras=a.extras&&typeof a.extras==="object"&&!Array.isArray(a.extras)?{...a.extras}:{};
    }else if(ex.extras&&typeof ex.extras==="object"&&!Array.isArray(ex.extras)){
      extras={};
      Object.entries(ex.extras).forEach(([k,v])=>{
        const fid=String(k||"").trim();if(!fid) return;
        if(v===null||v===undefined) return;
        if(typeof v==="number"){if(Number.isFinite(v)&&v>=0) extras[fid]=v; return;}
        const s=String(v).trim();
        if(s!=="") extras[fid]=s.slice(0,500);
      });
    }else{
      extras={};
    }
    const results={};
    if(status==="done") p.indicators.filter(i=>i.method==="SUM").forEach(i=>{results[i.id]=numeric(values[i.id]);});
    a.status=status;a.actual=status==="done"?actual:"";a.results=results;
    a.kendala=kendala;a.tindakLanjut=tindakLanjut;a.fakultas=fakultas;a.adaEksternal=adaEksternal;a.peserta=peserta;a.extras=extras;
    a.bukti=bukti;
    a.driveFolderId=ex.driveFolderId===undefined?(a.driveFolderId||""):String(ex.driveFolderId||"");
    a.driveFolderUrl=ex.driveFolderUrl===undefined?(a.driveFolderUrl||""):String(ex.driveFolderUrl||"");
    a.reminderSentAt=ex.reminderSentAt===undefined?(a.reminderSentAt||""):String(ex.reminderSentAt||"");
    return a;
  };
  const saveReport=(db,unit,p,month,raw,notes)=>{
    writable(unit,p);
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Pilih bulan laporan.");
    const KJ=getKJ(), isUnik=i=>!!(KJ&&KJ.adalahIndikatorUnik&&KJ.adalahIndikatorUnik(i.id));
    const values={};
    p.indicators.forEach(i=>{
      const v=raw[i.id]||{}, unik=isUnik(i);values[i.id]={
        target:i.method==="STAGE"?null:numeric(v.target),
        actual:(i.method==="MANUAL"&&!unik)?numeric(v.actual):null,
        stage:i.method==="STAGE"?text(v.stage,180):"",
        noActivity:(i.method==="COUNT"||i.method==="SUM"||unik)&&v.noActivity===true
      };
    });
    const id=p.id+"@"+month, report={id,program:p.id,unit,month,values,notes:text(notes,1000)};
    const index=db.reports.findIndex(r=>r.id===id);
    if(index===-1) db.reports.push(report);else db.reports[index]=report;
    return report;
  };
  const rollup=(db,p,month,report)=>{
    const eligible=db.activities.filter(a=>a.unit===p.unit&&a.program===p.id&&a.kind==="report"&&a.published&&a.status==="done"&&a.actual.slice(0,7)===month);
    const KJ=getKJ(), isUnik=i=>!!(KJ&&KJ.adalahIndikatorUnik&&KJ.adalahIndikatorUnik(i.id));
    return p.indicators.map(i=>{
      const x=report?.values[i.id]||{},target=x.target??null,stage=x.stage||"";
      let actual=null, have=null;
      if(isUnik(i)){
        const u=KJ.hitungIndikatorUnik(i.id,eligible);
        actual=eligible.length?u.count:(x.noActivity?0:null);
        const status=actual!==null?"Lengkap":"Belum dilaporkan";
        return {...i,target,actual,stage,have:null,eligible:eligible.length,status,ratio:target>0&&status==="Lengkap"&&actual!==null?Math.min(actual/target,1):null,unikItems:u.items};
      }
      if(i.method==="COUNT") actual=eligible.length||(x.noActivity?0:null);
      if(i.method==="SUM"){
        const known=eligible.map(a=>a.results[i.id]).filter(v=>Number.isFinite(v)&&v>=0);
        have=known.length;
        actual=have?known.reduce((a,b)=>a+b,0):(!eligible.length&&x.noActivity?0:null);
      }
      if(i.method==="MANUAL") actual=x.actual??null;
      const partial=i.method==="SUM"&&actual!==null&&have<eligible.length;
      const status=partial?"Parsial":(stage||actual!==null)?"Lengkap":"Belum dilaporkan";
      return {...i,target,actual,stage,have,eligible:eligible.length,status,ratio:target>0&&status==="Lengkap"&&actual!==null?Math.min(actual/target,1):null};
    });
  };
  const exportsFor=(db)=>({
    agenda:db.activities.filter(a=>a.published).map(({id,title,unit,program,kind,day,start,end,status,actual})=>({id,title,unit,program,kind,day,start,end,status,actual})),
    laporan:db.reports.map(({id,program,unit,month})=>({id,program,unit,month})),
    capaian:db.reports.flatMap(r=>{
      const p=db.programs.find(p=>p.id===r.program);
      return p?rollup(db,p,r.month,r).map(({name,measure,method,target,actual,stage,have,eligible,status,ratio})=>({laporan:r.id,unit:r.unit,bulan:r.month,program:p.name,indikator:name,satuan:measure,metode:method,target,aktual:actual,tahap:stage,terisi:have,kegiatan_sah:eligible,status,capaian:ratio})):[];
    })
  });
  return {units,label,methods,suggestions,initial,publish,finishMeet,importAgenda,classify,addProgram,recordResult,saveReport,rollup,exportsFor};
});

// Aturan bukti wajib per 5 jenis kegiatan, validasi unggahan, penamaan folder Drive,
// dan kandidat pengingat 3 hari (Tahap 4, to-do 43).
// Modul UMD murni: jalan di Node, Apps Script, dan browser tanpa DOM/jaringan. (c) CEDC UNPRI.
(function(root, build){
  const api=build();
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.CEDC_BUKTI=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";

  const KATEGORI=Object.freeze(["foto","notulen","dokumen"]);
  const LABEL_KATEGORI=Object.freeze({
    foto:"Foto kegiatan",
    notulen:"Notulen",
    dokumen:"Dokumen hasil"
  });
  const MAX_SIZE_BYTES=10485760; // 10 MB = 10 * 1024 * 1024
  const MAX_THUMB_CHARS=45000;
  const ROOT_FOLDER_NAME="CEDC Portal - Bukti Kegiatan";
  const REMINDER_DAYS=3;
  const BULAN_NAMA=Object.freeze([
    "Januari","Februari","Maret","April","Mei","Juni",
    "Juli","Agustus","September","Oktober","November","Desember"
  ]);

  const ALLOWED_MIME=Object.freeze({
    foto:Object.freeze(["image/jpeg","image/png","image/webp"]),
    notulen:Object.freeze([
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "image/webp",
      "text/plain"
    ]),
    dokumen:Object.freeze([
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "image/jpeg",
      "image/png",
      "image/webp"
    ])
  });

  const ATURAN_JENIS=Object.freeze({
    acara:Object.freeze({
      wajib:Object.freeze([Object.freeze({kategori:"foto",min:1,label:"Foto kegiatan"})]),
      opsional:false,
      label:"Minimal 1 foto kegiatan"
    }),
    rapat:Object.freeze({
      wajib:Object.freeze([Object.freeze({kategori:"notulen",min:1,label:"Notulen rapat"})]),
      opsional:false,
      label:"Minimal 1 notulen rapat"
    }),
    kunjungan:Object.freeze({
      wajib:Object.freeze([
        Object.freeze({kategori:"foto",min:1,label:"Foto kegiatan"}),
        Object.freeze({kategori:"notulen",min:1,label:"Notulen atau berita acara"})
      ]),
      opsional:false,
      label:"Minimal 1 foto kegiatan dan 1 notulen"
    }),
    layanan:Object.freeze({
      wajib:Object.freeze([]),
      opsional:true,
      label:"Tidak ada bukti wajib (opsional)"
    }),
    dokumen:Object.freeze({
      wajib:Object.freeze([Object.freeze({kategori:"dokumen",min:1,label:"Dokumen hasil"})]),
      opsional:false,
      label:"Minimal 1 dokumen hasil"
    })
  });

  const isValidDate=s=>{
    if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d=new Date(s+"T00:00:00Z");
    return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;
  };

  const dayDiff=(fromIso,toIso)=>{
    const a=Date.parse(fromIso+"T00:00:00Z");
    const b=Date.parse(toIso+"T00:00:00Z");
    return Math.floor((b-a)/86400000);
  };

  const aturanWajib=jenis=>{
    const j=String(jenis||"").trim();
    if(Object.prototype.hasOwnProperty.call(ATURAN_JENIS,j)){
      const cfg=ATURAN_JENIS[j];
      return {
        jenis:j,
        wajib:cfg.wajib.map(x=>({kategori:x.kategori,min:x.min,label:x.label})),
        opsional:cfg.opsional,
        label:cfg.label
      };
    }
    return {
      jenis:j,
      wajib:[],
      opsional:true,
      label:"Tidak ada bukti wajib (opsional)"
    };
  };

  const formatKekurangan=(aturan,kurang)=>{
    if(!kurang.length) return "";
    const names=kurang.map(x=>x.label);
    const joined=names.length===1?names[0]:(names.length===2?(names[0]+" dan "+names[1]):(names.slice(0,-1).join(", ")+" dan "+names[names.length-1]));
    const aturanText=aturan.label?aturan.label.charAt(0).toLowerCase()+aturan.label.slice(1):"";
    return aturanText?("Belum ada "+joined+" ("+aturanText+")."):("Belum ada "+joined+".");
  };

  const cekBuktiWajib=(jenis,buktiAktif)=>{
    const counts={foto:0,notulen:0,dokumen:0};
    (Array.isArray(buktiAktif)?buktiAktif:[]).forEach(item=>{
      if(!item||item.status==="deleted") return;
      const kat=String(item.category||item.kategori||"").trim();
      if(Object.prototype.hasOwnProperty.call(counts,kat)) counts[kat]++;
    });
    const aturan=aturanWajib(jenis);
    const wajib=aturan.wajib.map(w=>{
      const ada=counts[w.kategori]||0;
      return {
        kategori:w.kategori,
        min:w.min,
        label:w.label,
        ada,
        terpenuhi:ada>=w.min
      };
    });
    const kurang=wajib.filter(w=>!w.terpenuhi).map(w=>({
      kategori:w.kategori,
      min:w.min,
      label:w.label,
      ada:w.ada,
      terpenuhi:false,
      kurangCount:w.min-w.ada
    }));
    const ok=kurang.length===0;
    const pesan=ok?"":formatKekurangan(aturan,kurang);
    return {ok,wajib,kurang,counts,pesan};
  };

  const ringkasKekurangan=(jenis,buktiAktif)=>cekBuktiWajib(jenis,buktiAktif).pesan;

  const sanitizeFileName=raw=>{
    let s=String(raw==null?"":raw).replace(/[\x00-\x1f\x7f]/g,"").trim();
    if(!s) return "";
    s=s.split(/[\\/]/).pop()||"";
    s=s.replace(/\s+/g," ").trim();
    s=s.replace(/^[.\s=+\-@]+/,"").trim();
    if(!s) return "";
    if(s.length>160){
      const dot=s.lastIndexOf(".");
      if(dot>0&&s.length-dot<=12){
        const ext=s.slice(dot);
        s=s.slice(0,160-ext.length).trim()+ext;
      }else{
        s=s.slice(0,160).trim();
      }
    }
    return s;
  };

  const validasiUnggah=(item,opts={})=>{
    if(!item||typeof item!=="object"||Array.isArray(item)){
      throw new Error("Data unggahan bukti tidak valid.");
    }
    const requireData=!!(opts&&opts.requireData===true);
    const category=String(item.category!==undefined?item.category:(item.kategori||"")).trim();
    if(!KATEGORI.includes(category)){
      throw new Error("Kategori bukti harus foto, notulen, atau dokumen.");
    }

    const rawMime=String(item.mimeType!==undefined?item.mimeType:(item.mime_type||"")).trim().toLowerCase().split(";")[0].trim();
    const mimeType=rawMime==="image/jpg"?"image/jpeg":rawMime;
    if(!ALLOWED_MIME[category].includes(mimeType)){
      throw new Error("Format berkas ("+(mimeType||"tidak dikenal")+") tidak diizinkan untuk kategori "+LABEL_KATEGORI[category].toLowerCase()+".");
    }

    const rawFileName=item.fileName!==undefined?item.fileName:(item.file_name||"");
    if(typeof rawFileName!=="string"&&rawFileName!==undefined&&rawFileName!==null){
      throw new Error("Nama berkas bukti tidak valid.");
    }
    const fileName=sanitizeFileName(rawFileName);
    if(!fileName){
      throw new Error("Nama berkas bukti wajib diisi.");
    }

    const rawData=item.dataBase64!==undefined?item.dataBase64:item.data_base64;
    if(rawData!==undefined&&rawData!==null&&typeof rawData!=="string"){
      throw new Error("Format data berkas harus berupa teks base64.");
    }
    const hasData=typeof rawData==="string"&&rawData.trim()!=="";
    if(requireData&&!hasData){
      throw new Error("Isi berkas (dataBase64) wajib dikirim untuk diunggah.");
    }

    const rawSize=item.sizeBytes!==undefined?item.sizeBytes:item.size_bytes;
    const hasCallerSize=rawSize!==undefined&&rawSize!==null&&rawSize!=="";

    let sizeBytes=0;
    let dataBase64="";
    if(hasData){
      let b64=rawData.trim().replace(/^data:[^,]*;base64,/i,"").replace(/\s+/g,"");
      if(!b64||b64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)){
        throw new Error("Data berkas base64 tidak valid.");
      }
      const padding=b64.endsWith("==")?2:(b64.endsWith("=")?1:0);
      const decodedBytes=(b64.length*3)/4-padding;
      if(!Number.isInteger(decodedBytes)||decodedBytes<1){
        throw new Error("Ukuran berkas bukti tidak boleh kosong.");
      }
      if(decodedBytes>MAX_SIZE_BYTES){
        throw new Error("Ukuran berkas melebihi batas maksimal 10 MB.");
      }
      if(hasCallerSize){
        if(typeof rawSize==="boolean"||typeof rawSize==="object"){
          throw new Error("Ukuran berkas (sizeBytes) tidak valid.");
        }
        const callerSize=Number(rawSize);
        if(!Number.isInteger(callerSize)||callerSize!==decodedBytes){
          throw new Error("Ukuran berkas tidak cocok dengan isi berkas yang dikirim.");
        }
      }
      sizeBytes=decodedBytes;
      dataBase64=b64;
    }else{
      if(!hasCallerSize||typeof rawSize==="boolean"||typeof rawSize==="object"){
        throw new Error("Ukuran berkas (sizeBytes) wajib diisi.");
      }
      const nSize=Number(rawSize);
      if(!Number.isInteger(nSize)||nSize<1){
        throw new Error("Ukuran berkas bukti harus lebih dari 0 byte.");
      }
      if(nSize>MAX_SIZE_BYTES){
        throw new Error("Ukuran berkas melebihi batas maksimal 10 MB.");
      }
      sizeBytes=nSize;
    }

    const rawThumb=item.thumbData!==undefined?item.thumbData:(item.thumb_data!==undefined?item.thumb_data:"");
    if(rawThumb!==null&&rawThumb!==undefined&&typeof rawThumb!=="string"){
      throw new Error("Format pratinjau gambar (thumbData) tidak valid.");
    }
    const thumbData=String(rawThumb||"").trim();
    if(thumbData){
      if(!/^data:image\/(jpeg|png|webp);base64,/i.test(thumbData)){
        throw new Error("Pratinjau gambar harus berupa data URL JPEG, PNG, atau WebP.");
      }
      const thumbPayload=thumbData.replace(/^data:image\/(?:jpeg|png|webp);base64,/i,"");
      if(!thumbPayload||!/^[A-Za-z0-9+/]+={0,2}$/.test(thumbPayload)||thumbPayload.length%4===1||(thumbPayload.includes("=")&&thumbPayload.length%4!==0)){
        throw new Error("Pratinjau gambar harus berupa data URL base64 yang valid.");
      }
      if(thumbData.length>MAX_THUMB_CHARS){
        throw new Error("Ukuran pratinjau gambar melebihi batas sel lembar kerja.");
      }
    }

    return {
      category,
      fileName,
      mimeType,
      sizeBytes,
      dataBase64,
      thumbData
    };
  };

  const namaFolderBulan=ym=>{
    const s=String(ym||"").trim();
    const m=s.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
    if(!m) throw new Error("Format bulan folder harus YYYY-MM.");
    return s+" "+BULAN_NAMA[Number(m[2])-1];
  };

  const namaFolderKegiatan=act=>{
    if(!act||typeof act!=="object") throw new Error("Data kegiatan tidak valid untuk nama folder.");
    const id=String(act.id!==undefined?act.id:(act.activity_id||"")).trim();
    if(!id) throw new Error("ID kegiatan wajib diisi untuk nama folder.");
    const day=String(act.day!==undefined?act.day:(act.scheduled_date||"")).trim();
    if(!isValidDate(day)) throw new Error("Tanggal kegiatan tidak valid untuk nama folder.");
    let safeTitle=String(act.title||"").replace(/[\\/:*?"<>|\r\n\t]/g," ").replace(/\s+/g," ").trim();
    safeTitle=Array.from(safeTitle).slice(0,72).join("").trim();
    if(!safeTitle) safeTitle="Kegiatan";
    return day+" "+safeTitle+" ("+id.slice(0,8)+")";
  };

  const kandidatPengingat=(activities,todayWib)=>{
    let today;
    if(todayWib===undefined||todayWib===null||todayWib===""){
      today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Jakarta"}).format(new Date());
    }else{
      today=String(todayWib).trim();
      if(!isValidDate(today)) throw new Error("Tanggal hari ini (todayWib) harus berformat YYYY-MM-DD yang valid.");
    }
    const out=[];
    (Array.isArray(activities)?activities:[]).forEach(item=>{
      const raw=item&&item.record&&typeof item.record==="object"?item.record:item;
      if(!raw||typeof raw!=="object") return;
      const scheduled_date=String(raw.day!==undefined?raw.day:(raw.scheduled_date||"")).trim();
      if(!isValidDate(scheduled_date)) return;
      const published=raw.published===true||raw.published==="TRUE";
      if(!published) return;
      const classification=String(raw.kind!==undefined?raw.kind:(raw.classification||"")).trim();
      if(classification!=="report") return;
      const program_id=String(raw.program!==undefined?raw.program:(raw.program_id||"")).trim();
      if(!program_id) return;
      const status=String(raw.status||"").trim();
      if(status!=="scheduled") return;
      const reminder_sent_at=String(raw.reminderSentAt!==undefined?raw.reminderSentAt:(raw.reminder_sent_at||"")).trim();
      if(reminder_sent_at) return;
      const overdueDays=dayDiff(scheduled_date,today);
      if(overdueDays<REMINDER_DAYS) return;

      const activity_id=String(raw.id!==undefined?raw.id:(raw.activity_id||"")).trim();
      const unit_id=String(raw.unit!==undefined?raw.unit:(raw.unit_id||"")).trim();
      const start_wib=String(raw.start!==undefined?raw.start:(raw.start_wib||"")).trim();
      out.push({
        ...raw,
        id:activity_id,
        activity_id,
        unit:unit_id,
        unit_id,
        program:program_id,
        program_id,
        kind:classification,
        classification,
        day:scheduled_date,
        scheduled_date,
        start:start_wib,
        start_wib,
        overdueDays
      });
    });
    out.sort((a,b)=>{
      if(a.scheduled_date!==b.scheduled_date) return a.scheduled_date<b.scheduled_date?-1:1;
      if(a.start_wib!==b.start_wib) return a.start_wib<b.start_wib?-1:1;
      return a.activity_id<b.activity_id?-1:(a.activity_id>b.activity_id?1:0);
    });
    return out;
  };

  const susunEmailPengingat=(unit,items,portalUrl)=>{
    const u=String(unit||"").trim();
    const list=Array.isArray(items)?items:[];
    const url=String(portalUrl||"https://ilmanakbareffendi.github.io/portal-cedc/").trim();
    const subject="[Portal CEDC] Pengingat laporan kegiatan "+u+" ("+list.length+" kegiatan lewat 3 hari)";
    const lines=[
      "Yth. PIC Unit "+u+",",
      "",
      "Berikut daftar kegiatan yang telah melewati jadwal minimal 3 hari dan belum dilaporkan status pelaksanaannya di Portal Program Kerja CEDC UNPRI:",
      ""
    ];
    list.forEach((item,idx)=>{
      const title=String((item&&item.title)||"Kegiatan").trim();
      const day=String((item&&(item.scheduled_date||item.day))||"").trim();
      const pid=String((item&&(item.program_id||item.program))||"").trim();
      const pname=String((item&&(item.program_name||item.programName))||"").trim();
      const progLabel=pname?(pid?pname+" ("+pid+")":pname):(pid||"-");
      const actType=String((item&&(item.activityType||item.activity_type))||"").trim();
      const aturan=aturanWajib(actType);
      lines.push((idx+1)+". "+title);
      lines.push("   Tanggal jadwal: "+day);
      lines.push("   Program: "+progLabel);
      lines.push("   Bukti wajib saat lapor Terlaksana: "+aturan.label);
    });
    lines.push("");
    lines.push("Silakan buka Portal CEDC untuk melengkapi status kegiatan dan mengunggah bukti:");
    lines.push(url);
    lines.push("");
    lines.push("Terima kasih.");
    lines.push("Pusat Pengembangan Karir dan Kewirausahaan (CEDC) UNPRI");
    return {subject,body:lines.join("\n")};
  };

  return {
    KATEGORI,
    LABEL_KATEGORI,
    MAX_SIZE_BYTES,
    MAX_THUMB_CHARS,
    ROOT_FOLDER_NAME,
    REMINDER_DAYS,
    BULAN_NAMA,
    ALLOWED_MIME,
    ATURAN_JENIS,
    aturanWajib,
    cekBuktiWajib,
    ringkasKekurangan,
    validasiUnggah,
    namaFolderBulan,
    namaFolderKegiatan,
    kandidatPengingat,
    susunEmailPengingat
  };
});

// Metadata jenis kegiatan, 9 fakultas resmi UNPRI, pengurai tempel daftar peserta,
// dan penghitung otomatis indikator unik (Tahap 2, to-do 41).
// Modul UMD murni: jalan di Node, Apps Script, dan browser tanpa ketergantungan DOM/jaringan. (c) CEDC UNPRI.
(function(root, build){
  const api=build();
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.CEDC_KEGIATAN_JENIS=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const URUTAN_JENIS=Object.freeze(["acara","kunjungan","rapat","layanan","dokumen"]);
  const JENIS=Object.freeze({
    acara:Object.freeze({
      kode:"acara",
      label:"Acara dengan peserta",
      ket:"Isi angka hasil kegiatan, pilih fakultas sasaran bila relevan, dan saklar peserta eksternal.",
      wajibEksternal:false,
      tampilFakultas:true,
      labelSaklar:"Ada peserta eksternal?"
    }),
    kunjungan:Object.freeze({
      kode:"kunjungan",
      label:"Kunjungan atau audiensi",
      ket:"Daftar peserta eksternal tampil otomatis dan wajib minimal 1 orang.",
      wajibEksternal:true,
      tampilFakultas:false,
      labelSaklar:"Ada peserta eksternal?"
    }),
    rapat:Object.freeze({
      kode:"rapat",
      label:"Rapat atau koordinasi",
      ket:"Isian inti ringkas tanpa daftar hadir internal; tersedia saklar opsional bila ada peserta di luar CEDC.",
      wajibEksternal:false,
      tampilFakultas:true,
      labelSaklar:"Ada peserta di luar CEDC?"
    }),
    layanan:Object.freeze({
      kode:"layanan",
      label:"Layanan rutin",
      ket:"Isi angka hasil layanan bila ada indikator jumlah laporan dan saklar opsional peserta eksternal.",
      wajibEksternal:false,
      tampilFakultas:false,
      labelSaklar:"Ada peserta eksternal?"
    }),
    dokumen:Object.freeze({
      kode:"dokumen",
      label:"Pekerjaan dokumen atau sistem",
      ket:"Isian inti ringkas (status, tanggal, kendala, tindak lanjut) dan saklar opsional peserta eksternal.",
      wajibEksternal:false,
      tampilFakultas:false,
      labelSaklar:"Ada peserta eksternal?"
    })
  });

  // 9 Fakultas resmi UNPRI (T.A. 2026/2027, 52 prodi).
  const FAKULTAS=Object.freeze([
    Object.freeze({kode:"FKKG",nama:"Fakultas Kedokteran dan Kedokteran Gigi",prodi:18}),
    Object.freeze({kode:"FIKES",nama:"Fakultas Ilmu Kesehatan",prodi:4}),
    Object.freeze({kode:"FKK",nama:"Fakultas Keperawatan dan Kebidanan",prodi:5}),
    Object.freeze({kode:"FH",nama:"Fakultas Hukum",prodi:4}),
    Object.freeze({kode:"FEB",nama:"Fakultas Ekonomi dan Bisnis",prodi:5}),
    Object.freeze({kode:"FBK",nama:"Fakultas Bahasa dan Komunikasi",prodi:5}),
    Object.freeze({kode:"FP",nama:"Fakultas Pertanian",prodi:2}),
    Object.freeze({kode:"FPsi",nama:"Fakultas Psikologi",prodi:2}),
    Object.freeze({kode:"FAST",nama:"Fakultas Sains dan Teknologi",prodi:7})
  ]);
  const FAK_BY_CODE=new Map(FAKULTAS.map(f=>[f.kode.toLowerCase(),f.kode]));
  const FAK_BY_NAME=new Map(FAKULTAS.map(f=>[f.nama.toLowerCase(),f.kode]));
  const FAK_NAME=new Map(FAKULTAS.map(f=>[f.kode,f.nama]));

  // Peta bawaan 31 program katalog resmi (sheets/katalog_v2.js).
  const PETA_PROGRAM=Object.freeze({
    "CARU-P01":"dokumen",
    "CARU-P02":"acara",
    "CARU-P03":"acara",
    "CARU-P04":"dokumen",
    "CARU-P05":"layanan",
    "CARU-P06":"dokumen",
    "IRU-P01":"kunjungan",
    "IRU-P02":"kunjungan",
    "IRU-P04":"dokumen",
    "IIU-P01":"layanan",
    "IIU-P03":"dokumen",
    "IIU-P04":"dokumen",
    "IIU-P05":"dokumen",
    "IIU-P06":"dokumen",
    "IIU-P07":"layanan",
    "LAU-P01":"kunjungan",
    "LAU-P02":"dokumen",
    "LAU-P03":"rapat",
    "LAU-P04":"layanan",
    "LAU-P05":"layanan",
    "LAU-P07":"dokumen",
    "LAU-P08":"rapat",
    "LAU-P10":"kunjungan",
    "TEU-P01":"acara",
    "TEU-P02":"acara",
    "TEU-P03":"layanan",
    "TEU-P04":"acara",
    "QAU-P01":"dokumen",
    "QAU-P02":"dokumen",
    "QAU-P03":"dokumen",
    "QAU-P05":"rapat"
  });

  const INDIKATOR_UNIK=Object.freeze({
    "IRU-P01-i2":Object.freeze({source:"peserta",programId:"IRU-P01",label:"institusi"}),
    "IRU-P02-i2":Object.freeze({source:"peserta",programId:"IRU-P02",label:"institusi"}),
    "LAU-P01-i2":Object.freeze({source:"peserta",programId:"LAU-P01",label:"mitra"}),
    "CARU-P03-i2":Object.freeze({source:"fakultas",programId:"CARU-P03",label:"fakultas"})
  });

  const adalahJenis=k=>typeof k==="string"&&Object.prototype.hasOwnProperty.call(JENIS,k);
  const infoJenis=k=>adalahJenis(k)?JENIS[k]:JENIS.dokumen;
  const daftarJenis=()=>URUTAN_JENIS.map(k=>JENIS[k]);
  const dariKatalog=id=>{
    const s=String(id||"");
    return Object.prototype.hasOwnProperty.call(PETA_PROGRAM,s)?PETA_PROGRAM[s]:"";
  };
  const jenisProgram=programObjOrId=>{
    if(!programObjOrId) return "dokumen";
    if(typeof programObjOrId==="string"){
      if(adalahJenis(programObjOrId)) return programObjOrId;
      return dariKatalog(programObjOrId)||"dokumen";
    }
    const t=String(programObjOrId.activityType||programObjOrId.activity_type||"").trim();
    if(adalahJenis(t)) return t;
    return dariKatalog(programObjOrId.id||programObjOrId.program_id||"")||"dokumen";
  };

  const kodeFakultas=input=>{
    const s=String(input||"").trim().toLowerCase().replace(/\s+/g," ");
    if(!s) return "";
    return FAK_BY_CODE.get(s)||FAK_BY_NAME.get(s)||"";
  };
  const namaFakultas=kode=>{
    const k=kodeFakultas(kode);
    return k?(FAK_NAME.get(k)||""):"";
  };
  const normalisasiFakultasList=raw=>{
    if(raw===null||raw===undefined||raw==="") return [];
    const list=Array.isArray(raw)?raw:String(raw).split(",");
    const out=[],seen=new Set();
    list.forEach(item=>{
      const t=String(item==null?"":item).trim();
      if(!t) return;
      const k=kodeFakultas(t);
      if(!k) throw new Error("Kode fakultas tidak dikenal: "+t+".");
      if(!seen.has(k)){seen.add(k);out.push(k);}
    });
    return out;
  };

  const uraiTempelPeserta=teks=>{
    const out=[];
    String(teks||"").split(/\r?\n/).forEach(raw=>{
      let line=raw.trim();
      if(!line) return;
      line=line.replace(/^\s*(?:[-*\u2022]+|\d{1,3}[.)]|\[[ xX]?\])(?:\s+|$)/,"").trim();
      if(!line) return;
      let parts;
      if(/\t/.test(line)) parts=line.split(/\t/);
      else if(line.includes(";")) parts=line.split(";");
      else if(line.includes("|")) parts=line.split("|");
      else if(/\s+-\s+/.test(line)) parts=line.split(/\s+-\s+/);
      else if(line.includes(",")) parts=line.split(",");
      else parts=[line];
      const p=parts.map(x=>x.trim());
      let nama="",instansi="",jabatan="";
      if(p.length>=3){nama=p[0];instansi=p[1];jabatan=p.slice(2).join(", ").trim();}
      else if(p.length===2){nama=p[0];instansi=p[1];}
      else{nama=p[0];}
      nama=nama.slice(0,120).trim();
      instansi=instansi.slice(0,150).trim();
      jabatan=jabatan.slice(0,100).trim();
      if(!nama&&!instansi&&!jabatan) return;
      out.push({nama,instansi,jabatan});
    });
    return out;
  };

  const normalisasiInstansi=s=>String(s||"").trim().toLowerCase().replace(/\s+/g," ");
  const adalahIndikatorUnik=id=>Object.prototype.hasOwnProperty.call(INDIKATOR_UNIK,String(id||""));
  const hitungIndikatorUnik=(indicatorId,eligibleActivities,pesertaByActivity)=>{
    if(!adalahIndikatorUnik(indicatorId)) return null;
    const cfg=INDIKATOR_UNIK[String(indicatorId)];
    const seen=new Map();
    (eligibleActivities||[]).forEach(a=>{
      if(!a) return;
      if(cfg.source==="peserta"){
        const aid=a.activity_id||a.id;
        let list;
        if(pesertaByActivity instanceof Map) list=pesertaByActivity.get(aid)||[];
        else if(pesertaByActivity&&typeof pesertaByActivity==="object") list=pesertaByActivity[aid]||[];
        else list=a.peserta||[];
        (list||[]).forEach(p=>{
          if(!p) return;
          const raw=String(p.institution??p.instansi??"").trim();
          const key=normalisasiInstansi(raw);
          if(key&&!seen.has(key)) seen.set(key,raw);
        });
      }else if(cfg.source==="fakultas"){
        const rawList=Array.isArray(a.fakultas)?a.fakultas:String(a.fakultas_sasaran||"").split(",");
        rawList.forEach(f=>{
          const k=kodeFakultas(f);
          if(k&&!seen.has(k)) seen.set(k,k);
        });
      }
    });
    return {count:seen.size,items:[...seen.values()],source:cfg.source};
  };

  const ACTOR="tahap2-jenis@sistem.test";
  // Memasang activity_type bawaan pada program katalog yang activity_type-nya masih kosong.
  // Pilihan PIC yang sudah terisi tidak pernah ditimpa; tidak menaikkan revision atau mengubah jadwal.
  const pasang=(repo,peta=PETA_PROGRAM)=>repo.batch(()=>{
    repo.assertReady();
    const ds=repo.dataset,rows=repo.store.read("PROGRAMS"),ubah=[];
    let dipasang=0,dilewati=0;
    const total=Object.keys(peta).length;
    rows.forEach(row=>{
      if(row.dataset!==ds) return;
      if(!Object.prototype.hasOwnProperty.call(peta,row.program_id)) return;
      if(String(row.activity_type||"").trim()){dilewati++;return;}
      const jenis=peta[row.program_id];
      if(!adalahJenis(jenis)){dilewati++;return;}
      ubah.push(Object.assign({},row,{activity_type:jenis}));
      dipasang++;
    });
    if(ubah.length){
      const byId=new Map(ubah.map(r=>[r.program_id,r]));
      repo.store.replaceWhere("PROGRAMS",r=>r.dataset===ds&&byId.has(r.program_id),ubah);
      const logLen=repo.store.read("AUDIT_LOG").length,at=repo.clock();
      repo.store.replaceWhere("AUDIT_LOG",()=>false,ubah.map((r,i)=>({
        change_id:"chg-"+String(logLen+1+i).padStart(6,"0"),
        request_id:"pasang-tahap2-"+r.program_id+"-r"+r.revision,
        actor:ACTOR,
        entity_type:"program",
        entity_id:r.program_id,
        action:"pasang-tahap2",
        from_revision:r.revision,
        to_revision:r.revision,
        at,
        result:"ok",
        detail:"Pasang jenis kegiatan "+r.activity_type
      })));
    }
    return {dipasang,dilewati,total};
  });

  return {
    URUTAN_JENIS,
    JENIS,
    FAKULTAS,
    PETA_PROGRAM,
    INDIKATOR_UNIK,
    ACTOR,
    adalahJenis,
    infoJenis,
    daftarJenis,
    dariKatalog,
    jenisProgram,
    kodeFakultas,
    namaFakultas,
    normalisasiFakultasList,
    uraiTempelPeserta,
    normalisasiInstansi,
    adalahIndikatorUnik,
    hitungIndikatorUnik,
    pasang
  };
});

// Pustaka isian tambahan siap pilih, rekomendasi bertingkat, validasi usulan,
// dan pemasangan 14 isian awal (Tahap 3, to-do 42).
// Modul UMD murni: jalan di Node, Apps Script, dan browser tanpa DOM/jaringan. (c) CEDC UNPRI.
(function(root, build){
  const kj=typeof module!=="undefined"&&module.exports?require("./kegiatan_jenis.js"):root.CEDC_KEGIATAN_JENIS;
  const api=build(kj);
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.CEDC_PUSTAKA=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(KJ){
  "use strict";
  const JENIS_SAH=new Set(["acara","kunjungan","rapat","layanan","dokumen"]);
  const adalahJenis=k=>KJ&&typeof KJ.adalahJenis==="function"?KJ.adalahJenis(k):JENIS_SAH.has(k);
  const dariKatalog=id=>KJ&&typeof KJ.dariKatalog==="function"?KJ.dariKatalog(id):"";

  const TIPE_ISIAN=Object.freeze(["number","select","text"]);
  const LABEL_TIPE=Object.freeze({number:"Angka",select:"Pilihan",text:"Teks"});
  const TUNGGAL_SELECT=Object.freeze(["moda_pelaksanaan"]);
  const OPSI_EKSKLUSIF=Object.freeze({
    media_publikasi:Object.freeze(["Belum dipublikasikan"]),
    sumber_anggaran:Object.freeze(["Mandiri/Tanpa biaya"])
  });
  const TEKS_BERNOMOR=Object.freeze(["hasil_kesepakatan"]);
  const adalahMultiSelect=defOrId=>{
    if(!defOrId) return false;
    if(typeof defOrId==="string") return !TUNGGAL_SELECT.includes(defOrId.trim());
    if(defOrId.field_type&&defOrId.field_type!=="select") return false;
    return !TUNGGAL_SELECT.includes(String(defOrId.field_id||"").trim());
  };
  const opsiEksklusif=fid=>OPSI_EKSKLUSIF[String(fid||"").trim()]||[];
  const adalahBernomor=fid=>TEKS_BERNOMOR.includes(String(fid||"").trim());
  const uraiNilaiSelect=(rawVal,def)=>{
    if(rawVal===null||rawVal===undefined) return [];
    const optsList=def?(Array.isArray(def.options)&&def.options.length?def.options:normalisasiOpsi(def.unit_or_options)):[];
    const matchOpt=tok=>{
      const t=String(tok==null?"":tok).trim();
      if(!t) return "";
      if(!optsList.length) return t;
      return optsList.find(o=>o===t)||optsList.find(o=>o.toLowerCase()===t.toLowerCase())||"";
    };
    let tokens=[];
    if(Array.isArray(rawVal)){
      tokens=rawVal;
    }else{
      const s=String(rawVal).trim();
      if(!s) return [];
      const exact=optsList.length?matchOpt(s):"";
      if(exact) return [exact];
      if(s.startsWith("[")){
        try{
          const parsed=JSON.parse(s);
          tokens=Array.isArray(parsed)?parsed:s.split(/\s*(?:,|\||;|\n)\s*/);
        }catch(e){
          tokens=s.split(/\s*(?:,|\||;|\n)\s*/);
        }
      }else{
        tokens=s.split(/\s*(?:,|\||;|\n)\s*/);
      }
    }
    const out=[],seen=new Set();
    tokens.forEach(tok=>{
      const m=matchOpt(tok);
      if(m&&!seen.has(m)){seen.add(m);out.push(m);}
    });
    if(optsList.length&&out.length>1){
      out.sort((a,b)=>optsList.indexOf(a)-optsList.indexOf(b));
    }
    return out;
  };
  const gabungNilaiSelect=arr=>Array.isArray(arr)?arr.map(x=>String(x==null?"":x).trim()).filter(Boolean).join(", "):"";
  const toggleNilaiSelect=(curVal,clickedOpt,def)=>{
    const opt=String(clickedOpt??"").trim();
    if(!opt) return "";
    if(!adalahMultiSelect(def)){
      return String(curVal??"").trim()===opt?"":opt;
    }
    const cur=uraiNilaiSelect(curVal,def);
    const excl=opsiEksklusif(def&&def.field_id);
    let next;
    if(cur.includes(opt)){
      next=cur.filter(x=>x!==opt);
    }else if(excl.includes(opt)){
      next=[opt];
    }else{
      next=cur.filter(x=>!excl.includes(x)).concat([opt]);
    }
    const optsList=def?(Array.isArray(def.options)&&def.options.length?def.options:normalisasiOpsi(def.unit_or_options)):[];
    if(optsList.length&&next.length>1){
      next.sort((a,b)=>optsList.indexOf(a)-optsList.indexOf(b));
    }
    return gabungNilaiSelect(next);
  };
  const TIER_LABEL=Object.freeze({
    1:"Dipakai di program ini",
    2:"Sering dipakai di kegiatan sejenis",
    3:"Isian lain di pustaka"
  });
  const ACTOR="tahap3-pustaka@sistem.test";
  const FIELD_ID_RE=/^[a-z0-9][a-z0-9_]{1,59}$/;

  const adalahFieldId=id=>typeof id==="string"&&FIELD_ID_RE.test(id);

  const buatFieldId=(label,existingSet)=>{
    const used=existingSet instanceof Set
      ?existingSet
      :new Set(Array.isArray(existingSet)?existingSet:(existingSet&&typeof existingSet==="object"?Object.keys(existingSet):[]));
    let base=String(label||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")
      .replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"").replace(/_+/g,"_");
    base=base.slice(0,60).replace(/_+$/g,"");
    if(base.length<2) base="isian";
    if(!used.has(base)) return base;
    for(let n=2;;n++){
      const suffix="_"+n;
      let head=base.slice(0,60-suffix.length).replace(/_+$/g,"");
      if(!head) head="isian".slice(0,60-suffix.length);
      const cand=head+suffix;
      if(cand.length>=2&&!used.has(cand)) return cand;
    }
  };

  const normalisasiOpsi=raw=>{
    let list=[];
    if(Array.isArray(raw)){
      list=raw;
    }else if(typeof raw==="string"){
      const s=raw.trim();
      if(!s) return [];
      if(s.startsWith("[")){
        try{
          const parsed=JSON.parse(s);
          if(Array.isArray(parsed)) list=parsed;
          else list=s.includes("|")?s.split("|"):s.split(",");
        }catch(e){
          list=s.includes("|")?s.split("|"):s.split(",");
        }
      }else if(s.includes("|")){
        list=s.split("|");
      }else{
        list=s.split(",");
      }
    }
    const out=[],seen=new Set();
    list.forEach(x=>{
      const t=String(x==null?"":x).trim();
      if(t&&!seen.has(t)){seen.add(t);out.push(t);}
    });
    return out;
  };

  const normalisasiActivityTypes=raw=>{
    let list=[];
    if(Array.isArray(raw)){
      list=raw;
    }else if(typeof raw==="string"){
      const s=raw.trim();
      if(!s) return [];
      if(s.startsWith("[")){
        try{
          const parsed=JSON.parse(s);
          if(Array.isArray(parsed)) list=parsed;
          else list=s.split(",");
        }catch(e){
          list=s.split(",");
        }
      }else{
        list=s.split(",");
      }
    }
    const out=[],seen=new Set();
    list.forEach(x=>{
      const t=String(x==null?"":x).trim();
      if(t&&!seen.has(t)){seen.add(t);out.push(t);}
    });
    return out;
  };

  const normalisasiItem=row=>{
    const r=row&&typeof row==="object"?row:{};
    const field_id=String(r.field_id||"").trim();
    const label=String(r.label||"").trim();
    const field_type=TIPE_ISIAN.includes(r.field_type)?r.field_type:"text";
    const rawUoo=r.unit_or_options==null?"":String(r.unit_or_options).trim();
    let unit_or_options="",unit="",options=[],placeholder="";
    if(field_type==="number"){
      unit=rawUoo||String(r.unit||"").trim();
      unit_or_options=unit;
    }else if(field_type==="select"){
      options=normalisasiOpsi(rawUoo||(Array.isArray(r.options)?r.options:""));
      unit_or_options=options.join(" | ");
    }else{
      placeholder=rawUoo||String(r.placeholder||"").trim();
      unit_or_options=placeholder;
    }
    const activity_types=normalisasiActivityTypes(r.activity_types);
    const is_private=r.is_private===true||r.is_private==="TRUE";
    const status=r.status==="archived"?"archived":"active";
    const nSort=Number(r.sort_order);
    const sort_order=Number.isFinite(nSort)&&nSort>=0?Math.trunc(nSort):0;
    const created_by=String(r.created_by||"").trim();
    const updated_at=String(r.updated_at||"").trim();
    return {
      field_id,
      label,
      field_type,
      unit_or_options,
      unit,
      options,
      placeholder,
      activity_types,
      is_private,
      status,
      sort_order,
      created_by,
      updated_at
    };
  };

  const freezeItem=o=>{
    const n=normalisasiItem(o);
    Object.freeze(n.options);
    Object.freeze(n.activity_types);
    return Object.freeze(n);
  };

  const PUSTAKA_AWAL=Object.freeze([
    {field_id:"moda_pelaksanaan",label:"Moda pelaksanaan",field_type:"select",unit_or_options:"Luring (tatap muka) | Daring (online) | Hibrida",activity_types:[],is_private:false,sort_order:1},
    {field_id:"perusahaan_peserta",label:"Jumlah perusahaan atau mitra peserta",field_type:"number",unit_or_options:"perusahaan",activity_types:["acara","kunjungan"],is_private:false,sort_order:2},
    {field_id:"lowongan_tersedia",label:"Jumlah lowongan tersedia",field_type:"number",unit_or_options:"lowongan",activity_types:["acara","layanan"],is_private:false,sort_order:3},
    {field_id:"pelamar_masuk",label:"Jumlah pelamar atau pendaftar",field_type:"number",unit_or_options:"orang",activity_types:["acara","layanan"],is_private:false,sort_order:4},
    {field_id:"peserta_mahasiswa",label:"Jumlah peserta mahasiswa",field_type:"number",unit_or_options:"mahasiswa",activity_types:["acara","layanan"],is_private:false,sort_order:5},
    {field_id:"peserta_alumni",label:"Jumlah peserta alumni",field_type:"number",unit_or_options:"alumni",activity_types:["acara","layanan"],is_private:false,sort_order:6},
    {field_id:"peserta_dosen",label:"Jumlah peserta dosen",field_type:"number",unit_or_options:"dosen",activity_types:["acara","rapat","layanan"],is_private:false,sort_order:7},
    {field_id:"prodi_terlibat",label:"Program studi terlibat",field_type:"text",unit_or_options:"mis. Teknik Informatika, Manajemen",activity_types:["acara","rapat","kunjungan"],is_private:false,sort_order:8},
    {field_id:"bentuk_tindak_lanjut",label:"Bentuk tindak lanjut",field_type:"select",unit_or_options:"Penandatanganan MoU/MoA | Jadwal pertemuan lanjutan | Pengiriman proposal | Implementasi magang/rekrutmen | Penyusunan laporan | Lainnya",activity_types:["kunjungan","rapat"],is_private:false,sort_order:9},
    {field_id:"skor_kepuasan",label:"Skor kepuasan peserta",field_type:"number",unit_or_options:"skor",activity_types:["acara","layanan"],is_private:false,sort_order:10},
    {field_id:"media_publikasi",label:"Media publikasi",field_type:"select",unit_or_options:"Instagram CEDC | Website UNPRI | WhatsApp Grup | Prima Opportunities Hub | Media eksternal | Belum dipublikasikan",activity_types:["acara","kunjungan","layanan"],is_private:false,sort_order:11},
    {field_id:"tautan_publikasi",label:"Tautan publikasi atau berita",field_type:"text",unit_or_options:"URL berita atau unggahan",activity_types:["acara","kunjungan"],is_private:true,sort_order:12},
    {field_id:"sumber_anggaran",label:"Sumber pembiayaan",field_type:"select",unit_or_options:"Anggaran CEDC | Mitra/Sponsor | Mandiri/Tanpa biaya | Bersama fakultas",activity_types:[],is_private:false,sort_order:13},
    {field_id:"hasil_kesepakatan",label:"Poin kesepakatan utama",field_type:"text",unit_or_options:"Ringkas 1 sampai 2 poin",activity_types:["kunjungan","rapat"],is_private:true,sort_order:14}
  ].map(freezeItem));

  const validasiUnitOrOptions=(fieldType,rawUoo,rawAlt)=>{
    const val=rawUoo!=null?rawUoo:(rawAlt!=null?rawAlt:"");
    if(fieldType==="number"){
      if(typeof val==="boolean"||typeof val==="object") throw new Error("Isian bertipe Angka wajib memiliki satuan.");
      const u=String(val).trim();
      if(!u) throw new Error("Isian bertipe Angka wajib memiliki satuan.");
      if(u.length>40) throw new Error("Satuan isian maksimal 40 karakter.");
      return {unit_or_options:u,unit:u,options:[],placeholder:""};
    }
    if(fieldType==="select"){
      const src=rawUoo!=null?rawUoo:rawAlt;
      const opts=normalisasiOpsi(src);
      if(opts.length<1) throw new Error("Isian bertipe Pilihan wajib memiliki minimal 1 opsi.");
      return {unit_or_options:opts.join(" | "),unit:"",options:opts,placeholder:""};
    }
    if(typeof val==="boolean"||typeof val==="object") throw new Error("Petunjuk isian teks maksimal 120 karakter.");
    const hint=String(val).trim();
    if(hint.length>120) throw new Error("Petunjuk isian teks maksimal 120 karakter.");
    return {unit_or_options:hint,unit:"",options:[],placeholder:hint};
  };

  const validasiActivityTypes=raw=>{
    const list=normalisasiActivityTypes(raw);
    list.forEach(t=>{
      if(!adalahJenis(t)) throw new Error("Jenis kegiatan tidak valid: "+t+".");
    });
    return list;
  };

  const validasiItemPustaka=input=>{
    if(!input||typeof input!=="object"||Array.isArray(input)) throw new Error("Data item pustaka tidak valid.");
    const label=String(input.label??"").trim();
    if(!label||label.length>90) throw new Error("Nama isian wajib diisi (1 sampai 90 karakter).");
    const field_type=String(input.field_type||"").trim();
    if(!TIPE_ISIAN.includes(field_type)) throw new Error("Tipe isian harus number, select, atau text.");
    const rawUoo=input.unit_or_options!==undefined?input.unit_or_options:undefined;
    const rawAlt=field_type==="number"?input.unit:(field_type==="select"?input.options:input.placeholder);
    const uoo=validasiUnitOrOptions(field_type,rawUoo,rawAlt);
    const activity_types=validasiActivityTypes(input.activity_types);
    if(input.is_private!==undefined&&typeof input.is_private!=="boolean") throw new Error("Nilai is_private harus boolean.");
    const is_private=input.is_private===true;
    const status=input.status===undefined?"active":String(input.status).trim();
    if(status!=="active"&&status!=="archived") throw new Error("Status isian pustaka harus active atau archived.");
    const sortRaw=input.sort_order===undefined?0:input.sort_order;
    if(sortRaw===null||typeof sortRaw==="boolean"||typeof sortRaw==="object") throw new Error("Urutan isian (sort_order) harus bilangan bulat nol atau lebih.");
    const sort_order=Number(sortRaw);
    if(!Number.isInteger(sort_order)||sort_order<0) throw new Error("Urutan isian (sort_order) harus bilangan bulat nol atau lebih.");
    const field_id=input.field_id!==undefined&&String(input.field_id).trim()!==""?String(input.field_id).trim():"";
    if(field_id&&!adalahFieldId(field_id)) throw new Error("ID isian tidak valid (gunakan huruf kecil, angka, dan garis bawah, 2 sampai 60 karakter).");
    return {
      field_id,
      label,
      field_type,
      ...uoo,
      activity_types,
      is_private,
      status,
      sort_order
    };
  };

  const validasiUsulan=input=>{
    if(!input||typeof input!=="object"||Array.isArray(input)) throw new Error("Data usulan isian tidak valid.");
    const label=String(input.label??"").trim();
    if(label.length<2||label.length>90) throw new Error("Nama isian yang diusulkan wajib diisi (2 sampai 90 karakter).");
    const field_type=String(input.field_type||"").trim();
    if(!TIPE_ISIAN.includes(field_type)) throw new Error("Tipe isian harus number, select, atau text.");
    const rawUoo=input.unit_or_options!==undefined?input.unit_or_options:undefined;
    const rawAlt=field_type==="number"?input.unit:(field_type==="select"?input.options:input.placeholder);
    const uoo=validasiUnitOrOptions(field_type,rawUoo,rawAlt);
    const reason=String(input.reason??"").trim();
    if(reason.length<3||reason.length>300) throw new Error("Alasan usulan wajib diisi (3 sampai 300 karakter).");
    const activity_types=validasiActivityTypes(input.activity_types);
    if(input.is_private!==undefined&&typeof input.is_private!=="boolean") throw new Error("Nilai is_private harus boolean.");
    const is_private=input.is_private===true;
    return {
      label,
      field_type,
      ...uoo,
      reason,
      activity_types,
      is_private
    };
  };

  const toPustakaMap=src=>{
    if(src instanceof Map) return src;
    const m=new Map();
    if(Array.isArray(src)){
      src.forEach(item=>{
        if(!item||!item.field_id) return;
        const n=normalisasiItem(item);
        m.set(n.field_id,n);
      });
    }else if(src&&typeof src==="object"){
      Object.entries(src).forEach(([k,v])=>{
        if(!v) return;
        const n=normalisasiItem({...v,field_id:v.field_id||k});
        m.set(k,n);
      });
    }
    return m;
  };

  const validasiExtras=(extras,pustakaMap,opts={})=>{
    if(extras===null||extras===undefined) return {};
    if(typeof extras!=="object"||Array.isArray(extras)) throw new Error("Format isian tambahan (extras) tidak valid.");
    const pMap=toPustakaMap(pustakaMap);
    const curExtras=opts.curExtras&&typeof opts.curExtras==="object"?opts.curExtras:{};
    const allowArchived=opts.allowArchived===true;
    const out={};

    Object.entries(extras).forEach(([fid,rawVal])=>{
      const defRaw=pMap.get(fid);
      if(!defRaw) throw new Error("Isian tambahan '"+fid+"' tidak terdaftar di pustaka isian.");
      const def=defRaw.options&&defRaw.unit_or_options!==undefined?defRaw:normalisasiItem(defRaw);
      if(rawVal===null||rawVal===undefined||(typeof rawVal==="string"&&rawVal.trim()==="")) return;
      if(def.field_type==="select"&&adalahMultiSelect(def)&&Array.isArray(rawVal)&&rawVal.length===0) return;

      let cleanVal;
      if(def.field_type==="number"){
        if(typeof rawVal==="boolean"||typeof rawVal==="object") throw new Error(def.label+": harus berupa angka nol atau lebih.");
        const n=Number(typeof rawVal==="string"?rawVal.trim():rawVal);
        if(!Number.isFinite(n)||n<0) throw new Error(def.label+": harus berupa angka nol atau lebih.");
        cleanVal=n;
      }else if(def.field_type==="select"){
        if(typeof rawVal==="boolean"||(typeof rawVal==="object"&&!Array.isArray(rawVal))) throw new Error(def.label+": pilihan tidak valid.");
        const optsList=Array.isArray(def.options)&&def.options.length?def.options:normalisasiOpsi(def.unit_or_options);
        if(adalahMultiSelect(def)){
          let rawTokens=[];
          if(Array.isArray(rawVal)){
            rawTokens=rawVal;
          }else{
            const s=String(rawVal).trim();
            const exact=optsList.find(o=>o===s)||optsList.find(o=>o.toLowerCase()===s.toLowerCase());
            rawTokens=exact?[exact]:s.split(/\s*(?:,|\||;|\n)\s*/);
          }
          const matches=[],seen=new Set();
          rawTokens.forEach(tok=>{
            if(typeof tok==="boolean"||typeof tok==="object") throw new Error(def.label+": pilihan tidak valid.");
            const t=String(tok==null?"":tok).trim();
            if(!t) return;
            const m=optsList.find(o=>o===t)||optsList.find(o=>o.toLowerCase()===t.toLowerCase());
            if(!m) throw new Error(def.label+": pilihan '"+t+"' tidak tersedia di pustaka.");
            if(!seen.has(m)){seen.add(m);matches.push(m);}
          });
          if(!matches.length) return;
          const excl=opsiEksklusif(def.field_id);
          const nonExcl=matches.filter(m=>!excl.includes(m));
          const finalList=nonExcl.length?nonExcl:matches.slice(0,1);
          finalList.sort((a,b)=>optsList.indexOf(a)-optsList.indexOf(b));
          cleanVal=gabungNilaiSelect(finalList);
        }else{
          if(Array.isArray(rawVal)) throw new Error(def.label+": hanya boleh memilih satu opsi.");
          const s=String(rawVal).trim();
          const match=optsList.find(o=>o===s)||optsList.find(o=>o.toLowerCase()===s.toLowerCase());
          if(!match) throw new Error(def.label+": pilihan '"+s+"' tidak tersedia di pustaka.");
          cleanVal=match;
        }
      }else{
        if(typeof rawVal==="boolean"||typeof rawVal==="object") throw new Error(def.label+": harus berupa teks.");
        const s=String(rawVal).trim();
        const maxLen=adalahBernomor(def.field_id)?1000:500;
        if(s.length>maxLen) throw new Error(def.label+": teks maksimal "+maxLen+" karakter.");
        cleanVal=s;
      }

      if(def.status==="archived"&&!allowArchived){
        const hasPrev=Object.prototype.hasOwnProperty.call(curExtras,fid)&&curExtras[fid]!==null&&curExtras[fid]!==undefined&&String(curExtras[fid]).trim()!=="";
        let sameAsPrev=false;
        if(hasPrev){
          const prevRaw=curExtras[fid];
          if(def.field_type==="number"){
            const prevNum=typeof prevRaw==="boolean"?NaN:Number(typeof prevRaw==="string"?prevRaw.trim():prevRaw);
            sameAsPrev=Number.isFinite(prevNum)&&prevNum===cleanVal;
          }else{
            sameAsPrev=String(prevRaw).trim()===String(cleanVal).trim();
          }
        }
        if(!sameAsPrev){
          throw new Error("Isian '"+def.label+"' sudah diarsipkan dan tidak dapat ditambah atau diubah.");
        }
      }
      out[fid]=cleanVal;
    });

    return out;
  };

  const urutkanSaran=(pustaka,ctx={})=>{
    const exclude=new Set(Array.isArray(ctx.excludeFieldIds)?ctx.excludeFieldIds:(ctx.excludeFieldIds instanceof Set?ctx.excludeFieldIds:[]));
    const search=String(ctx.search??ctx.q??"").trim().toLowerCase();
    const targetPid=String(ctx.programId||"").trim();
    const targetType=String(ctx.activityType||"").trim();

    const progTypeMap=new Map();
    if(ctx.programs instanceof Map){
      ctx.programs.forEach((p,k)=>{
        const t=typeof p==="string"?p:(p&&(p.activityType||p.activity_type)||"");
        if(t) progTypeMap.set(k,t);
      });
    }else if(Array.isArray(ctx.programs)){
      ctx.programs.forEach(p=>{
        if(!p) return;
        const pid=p.id||p.program_id;
        const t=p.activityType||p.activity_type||"";
        if(pid&&t) progTypeMap.set(pid,t);
      });
    }else if(ctx.programs&&typeof ctx.programs==="object"){
      Object.entries(ctx.programs).forEach(([k,v])=>{
        const t=typeof v==="string"?v:(v&&(v.activityType||v.activity_type)||"");
        if(t) progTypeMap.set(k,t);
      });
    }
    const resolveProgramType=pid=>progTypeMap.get(pid)||dariKatalog(pid)||"";

    const progCounts=new Map(),typeCounts=new Map();
    (ctx.activities||[]).forEach(a=>{
      if(!a||!a.extras||typeof a.extras!=="object") return;
      const pid=String(a.program||a.program_id||"").trim();
      const inProg=!!(targetPid&&pid===targetPid);
      const inType=!!(targetType&&pid&&resolveProgramType(pid)===targetType);
      if(!inProg&&!inType) return;
      Object.entries(a.extras).forEach(([fid,val])=>{
        if(val===null||val===undefined||(typeof val==="string"&&val.trim()==="")) return;
        if(inProg) progCounts.set(fid,(progCounts.get(fid)||0)+1);
        if(inType) typeCounts.set(fid,(typeCounts.get(fid)||0)+1);
      });
    });

    const items=(pustaka||[]).map(normalisasiItem).filter(item=>{
      if(item.status!=="active") return false;
      if(exclude.has(item.field_id)) return false;
      if(search){
        const hay=(item.label+" "+item.field_id+" "+item.unit_or_options).toLowerCase();
        if(!hay.includes(search)) return false;
      }
      return true;
    }).map(item=>{
      const usedInProgram=progCounts.get(item.field_id)||0;
      const usedInSameType=typeCounts.get(item.field_id)||0;
      const hasTypeTag=!!(targetType&&item.activity_types.includes(targetType));
      let tier=3;
      if(usedInProgram>0) tier=1;
      else if(targetType&&(usedInSameType>0||hasTypeTag)) tier=2;
      return {
        ...item,
        tier,
        tierLabel:TIER_LABEL[tier],
        usedInProgram,
        usedInSameType
      };
    });

    items.sort((a,b)=>{
      if(a.tier!==b.tier) return a.tier-b.tier;
      if(a.tier===1&&b.usedInProgram!==a.usedInProgram) return b.usedInProgram-a.usedInProgram;
      if(a.tier===2){
        if(b.usedInSameType!==a.usedInSameType) return b.usedInSameType-a.usedInSameType;
        const aTag=a.activity_types.includes(targetType)?1:0;
        const bTag=b.activity_types.includes(targetType)?1:0;
        if(bTag!==aTag) return bTag-aTag;
      }
      if(a.sort_order!==b.sort_order) return a.sort_order-b.sort_order;
      return a.label.localeCompare(b.label);
    });

    return items;
  };

  const kelompokkanSaran=(pustaka,ctx={})=>{
    const sorted=urutkanSaran(pustaka,ctx);
    return [1,2,3].map(tier=>({
      tier,
      label:TIER_LABEL[tier],
      items:sorted.filter(x=>x.tier===tier)
    })).filter(g=>g.items.length>0);
  };

  const pasang=(repo,items=PUSTAKA_AWAL)=>repo.batch(()=>{
    repo.assertReady();
    const schemaRef=typeof module!=="undefined"&&module.exports?require("./schema.js"):(typeof globalThis!=="undefined"?globalThis.CEDC_SCHEMA:null);
    if(schemaRef&&typeof schemaRef.ensureHeaders==="function"){
      schemaRef.ensureHeaders(repo.store,["PUSTAKA_ISIAN"]);
    }else if(!repo.store.hasTab("PUSTAKA_ISIAN")){
      repo.store.createTab("PUSTAKA_ISIAN");
      repo.store.setHeader("PUSTAKA_ISIAN",["field_id","label","field_type","unit_or_options","activity_types","is_private","status","sort_order","created_by","updated_at","dataset"]);
    }
    const ds=repo.dataset;
    const existingRows=repo.store.read("PUSTAKA_ISIAN").filter(r=>r.dataset===ds);
    const existingIds=new Set(existingRows.map(r=>r.field_id));
    const at=repo.clock();
    const toInsert=[];
    let dipasang=0,dilewati=0;
    const list=Array.isArray(items)?items:[];
    list.forEach(raw=>{
      const item=normalisasiItem(raw);
      if(!item.field_id||existingIds.has(item.field_id)){dilewati++;return;}
      existingIds.add(item.field_id);
      toInsert.push({
        field_id:item.field_id,
        label:item.label,
        field_type:item.field_type,
        unit_or_options:item.unit_or_options,
        activity_types:item.activity_types.join(","),
        is_private:!!item.is_private,
        status:"active",
        sort_order:item.sort_order,
        created_by:"sistem@cedc",
        updated_at:at,
        dataset:ds
      });
      dipasang++;
    });
    if(toInsert.length){
      repo.store.replaceWhere("PUSTAKA_ISIAN",()=>false,toInsert);
      const logLen=repo.store.read("AUDIT_LOG").length;
      repo.store.replaceWhere("AUDIT_LOG",()=>false,toInsert.map((r,i)=>({
        change_id:"chg-"+String(logLen+1+i).padStart(6,"0"),
        request_id:"pasang-tahap3-"+r.field_id,
        actor:ACTOR,
        entity_type:"pustaka",
        entity_id:r.field_id,
        action:"pasang-tahap3",
        from_revision:null,
        to_revision:1,
        at,
        result:"ok",
        detail:"Pasang pustaka isian "+r.label
      })));
    }
    return {dipasang,dilewati,total:list.length};
  });

  return {
    PUSTAKA_AWAL,
    TIPE_ISIAN,
    LABEL_TIPE,
    TIER_LABEL,
    TUNGGAL_SELECT,
    OPSI_EKSKLUSIF,
    TEKS_BERNOMOR,
    ACTOR,
    adalahFieldId,
    adalahMultiSelect,
    opsiEksklusif,
    adalahBernomor,
    uraiNilaiSelect,
    gabungNilaiSelect,
    toggleNilaiSelect,
    buatFieldId,
    normalisasiOpsi,
    normalisasiItem,
    validasiItemPustaka,
    validasiUsulan,
    validasiExtras,
    urutkanSaran,
    kelompokkanSaran,
    pasang
  };
});

// Jadwal bulan aktif per program (keputusan Ilman 13 Des 2026). Modul murni: Node, Apps Script, dan UI portal.
// Mode: monthly = Setiap bulan, months = Bulan tertentu (1-12), activity = Sesuai kegiatan.
// Program AKTIF di bulan X bila: laporan X sudah tersimpan, ATAU diaktifkan manual untuk X, ATAU ada kegiatan
// terhubung di X (jadwal/tanggal aktual, tidak dibatalkan), ATAU X = bulan program dibuat, ATAU jadwalnya cocok.
// Program tidak aktif tidak tampil di Perlu tindakan, Laporan, dan hitungan "n dari m". Tenggat tetap tgl 5 bulan berikutnya.
(function(root, build){
  const api=build();
  if(typeof module!=="undefined") module.exports=api; else root.CEDC_JADWAL=api;
})(globalThis,function(){
  "use strict";
  const MODES=["monthly","months","activity"];
  const B3=["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
  const isMonth=s=>typeof s==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(s);
  const list=v=>Array.isArray(v)?v:String(v??"").split(",");
  // Bentuk baku di objek program (API dan UI): {mode, bulan:[1..12], tambah:["YYYY-MM"], dibuat:"YYYY-MM"|""}.
  const baca=j=>{
    j=j||{};
    const mode=MODES.includes(j.mode)?j.mode:"monthly";
    const bulan=[...new Set(list(j.bulan).map(x=>Number(String(x).trim())).filter(n=>Number.isInteger(n)&&n>=1&&n<=12))].sort((a,b)=>a-b);
    const tambah=[...new Set(list(j.tambah).map(x=>String(x).trim()).filter(isMonth))].sort();
    return {mode:mode==="months"&&!bulan.length?"activity":mode,bulan:mode==="months"?bulan:[],tambah,dibuat:isMonth(j.dibuat)?j.dibuat:""};
  };
  // Baris tab PROGRAMS (kolom kosong pada program lama = Setiap bulan).
  const dariBaris=r=>baca({mode:r&&r.schedule_mode||"monthly",bulan:r&&r.schedule_months,tambah:r&&r.extra_months,dibuat:r&&r.created_month});
  const keBaris=j=>{const x=baca(j);return {schedule_mode:x.mode,schedule_months:x.bulan.join(",")||null,extra_months:x.tambah.join(",")||null,created_month:x.dibuat||null};};
  // Hanya jadwal (tanpa kegiatan, manual, laporan). Bulan dibuat tidak membatasi bulan lalu: program yang dibuat
  // tgl 1-5 masih bisa dipakai melaporkan bulan sebelumnya.
  const terjadwal=(j,mo)=>{
    const x=baca(j);if(!isMonth(mo)) return false;
    if(x.mode==="monthly") return true;
    if(x.mode==="months") return x.bulan.includes(Number(mo.slice(5,7)));
    return false;
  };
  // Kegiatan bentuk UI {program,day,actual,status,published,kind}; baris Sheets dinormalkan dulu lewat kegiatanBaris.
  const kegiatanBaris=a=>({program:a.program_id||"",day:a.scheduled_date||"",actual:a.actual_date||"",status:a.status,published:a.published===true,kind:a.classification});
  const kegiatanDi=(acts,pid,mo)=>(acts||[]).filter(a=>a&&a.program===pid&&a.published&&a.kind!=="draft"&&a.status!=="cancelled"&&(String(a.day||"").slice(0,7)===mo||String(a.actual||"").slice(0,7)===mo));
  // Alasan program aktif di bulan mo, atau null. ctx: {kegiatan:jumlah, laporan:boolean}.
  const alasan=(j,mo,ctx={})=>{
    const x=baca(j);
    if(ctx.laporan) return "laporan";
    if(x.tambah.includes(mo)) return "manual";
    if(ctx.kegiatan>0) return "kegiatan";
    if(x.dibuat&&x.dibuat===mo) return "baru";
    return terjadwal(x,mo)?"jadwal":null;
  };
  const aktif=(j,mo,ctx)=>alasan(j,mo,ctx)!==null;
  // Tambah/hapus bulan aktif manual. Mengembalikan jadwal baru (tidak mengubah masukan).
  const aktifkan=(j,mo,on=true)=>{const x=baca(j);if(!isMonth(mo)) return x;const s=new Set(x.tambah);on?s.add(mo):s.delete(mo);return baca({...x,tambah:[...s]});};
  const teks=j=>{const x=baca(j);return x.mode==="monthly"?"Setiap bulan":x.mode==="activity"?"Sesuai kegiatan":ringkasBulan(x.bulan);};
  // [2,3,4,5,6,9,10,11,12] -> "Feb-Jun, Sep-Des"
  const ringkasBulan=b=>{
    const out=[];let i=0;
    while(i<b.length){let k=i;while(k+1<b.length&&b[k+1]===b[k]+1)k++;out.push(k-i>=2?B3[b[i]-1]+"–"+B3[b[k]-1]:b.slice(i,k+1).map(n=>B3[n-1]).join(", "));i=k+1;}
    return out.join(", ");
  };
  return {MODES,B3,isMonth,baca,dariBaris,keBaris,terjadwal,kegiatanBaris,kegiatanDi,alasan,aktif,aktifkan,teks,ringkasBulan};
});

// Modul bersama metadata indikator Program Kerja CEDC (UMD: Node, Apps Script, browser).
// Kode internal workbook (COUNT, SUM, MANUAL, STAGE) tetap dipakai untuk Looker dan data lama;
// modul ini menerjemahkannya ke bahasa sehari-hari untuk PIC unit dan bot Tanya CEDC. (c) CEDC UNPRI.
(function(root, build){
  const api=build();
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.CEDC_INDIKATOR=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const METODE=Object.freeze({
    COUNT:Object.freeze({
      kode:"COUNT",
      label:"Dihitung otomatis dari jumlah kegiatan",
      pendek:"Otomatis (jumlah kegiatan)",
      ket:"Tiap kegiatan yang dilaporkan Terlaksana menambah angka 1 secara otomatis.",
      contoh:"Misalnya: 2 kegiatan",
      otomatis:true
    }),
    SUM:Object.freeze({
      kode:"SUM",
      label:"Dijumlah dari laporan kegiatan",
      pendek:"Otomatis (jumlah laporan)",
      ket:"Angka diisi tiap kali Lapor kegiatan (mis. jumlah peserta), lalu dijumlah otomatis di laporan bulanan.",
      contoh:"Misalnya: 25 peserta",
      otomatis:true
    }),
    MANUAL:Object.freeze({
      kode:"MANUAL",
      label:"Diisi sendiri tiap bulan",
      pendek:"Diisi sendiri",
      ket:"Angka diketik langsung oleh PIC di halaman Lengkapi laporan bulanan.",
      contoh:"Misalnya: 120 responden",
      otomatis:false
    }),
    STAGE:Object.freeze({
      kode:"STAGE",
      label:"Tahapan pekerjaan",
      pendek:"Tahapan pekerjaan",
      ket:"Kemajuan ditulis berupa tahapan (mis. draf, review, disahkan) tanpa target angka.",
      contoh:"Misalnya: Draf -> Review -> Disahkan",
      otomatis:false
    })
  });
  const URUTAN_METODE=Object.freeze(["COUNT","SUM","MANUAL","STAGE"]);
  const SATUAN_STANDAR=Object.freeze([
    Object.freeze({grup:"Orang & Peserta",daftar:Object.freeze(["orang","mahasiswa","kehadiran","peserta","responden","dosen","praktisi"])}),
    Object.freeze({grup:"Kegiatan & Layanan",daftar:Object.freeze(["kegiatan","sesi","batch","pelatihan","audiensi","kunjungan"])}),
    Object.freeze({grup:"Mitra & Unit",daftar:Object.freeze(["institusi","mitra","fakultas","prodi","unit","kampus","unit usaha"])}),
    Object.freeze({grup:"Dokumen & Capaian",daftar:Object.freeze(["dokumen","SOP","temuan","peluang","tahap","skor","% lulusan","% responden","bulan"])})
  ]);
  const SATUAN_FLAT=SATUAN_STANDAR.reduce((a,g)=>a.concat(g.daftar),[]);
  const normSat=s=>String(s||"").trim().toLowerCase().replace(/\s+/g," ");
  const SATUAN_MAP=new Map(SATUAN_FLAT.map(s=>[normSat(s),s]));
  const daftarSatuan=()=>SATUAN_FLAT.slice();
  const adalahSatuanStandar=s=>SATUAN_MAP.has(normSat(s));
  const MAKS_INDIKATOR=3;
  const PERINGATAN_MAKS="Disarankan maksimal 3 indikator agar laporan bulanan tetap ringkas.";
  const UNIK=Object.freeze({
    "IRU-P01-i2":"Institusi yang sama dua kali dalam sebulan tetap dihitung satu.",
    "IRU-P02-i2":"Institusi yang sama dua kali dalam sebulan tetap dihitung satu.",
    "LAU-P01-i2":"Mitra yang sama dua kali dalam sebulan tetap dihitung satu.",
    "CARU-P03-i2":"Fakultas yang sama dua kali dalam sebulan tetap dihitung satu."
  });
  const metode=m=>METODE[String(m||"").toUpperCase()]||METODE.MANUAL;
  const labelMetode=m=>metode(m).label;
  const labelPendek=m=>metode(m).pendek;
  const ketMetode=m=>metode(m).ket;
  const otomatisUnik=id=>Object.prototype.hasOwnProperty.call(UNIK,String(id||""));
  const otomatis=(m,id)=>!!metode(m).otomatis||(id!==undefined&&otomatisUnik(id));
  const utama=idx=>Number(idx)===0;
  const infoUnik=id=>otomatisUnik(id)?UNIK[String(id)]:"";
  const contohIndikator=ind=>{
    if(!ind) return "";
    if(typeof ind==="string") return metode(ind).contoh;
    const ex=String(ind.example||ind.contoh||"").trim();
    if(ex) return /^mis/i.test(ex)?ex:"Misalnya: "+ex;
    const m=String(ind.method||"").toUpperCase();
    if(m==="STAGE") return METODE.STAGE.contoh;
    const satuan=String(ind.measure||ind.unit||"").trim();
    if(satuan) return "Misalnya: 10 "+satuan;
    return metode(m).contoh;
  };
  return {METODE,URUTAN_METODE,SATUAN_STANDAR,daftarSatuan,adalahSatuanStandar,MAKS_INDIKATOR,PERINGATAN_MAKS,UNIK,metode,labelMetode,labelPendek,ketMetode,otomatis,otomatisUnik,utama,infoUnik,contohIndikator};
});

// Modul ekspor laporan PDF (HTML siap cetak) dan Excel (.xlsx murni tanpa pustaka luar) untuk Tahap 5 (to-do 44).
// Modul UMD murni: jalan di Node, Apps Script V8, dan browser. (c) CEDC UNPRI.
(function(root, build){
  let BI=null,IND=null,KJ=null,J=null,PUST=null,BUK=null;
  if(typeof module!=="undefined"&&module.exports){
    BI=require("./projection.js");
    IND=require("./indikator.js");
    KJ=require("./kegiatan_jenis.js");
    J=require("./jadwal.js");
    try{PUST=require("./pustaka_isian.js");}catch(e){PUST=null;}
    try{BUK=require("./bukti.js");}catch(e){BUK=null;}
  }else{
    BI=root.CEDC_BI||null;
    IND=root.CEDC_INDIKATOR||null;
    KJ=root.CEDC_KEGIATAN_JENIS||null;
    J=root.CEDC_JADWAL||null;
    PUST=root.CEDC_PUSTAKA||null;
    BUK=root.CEDC_BUKTI||null;
  }
  const api=build({BI,IND,KJ,J,PUST,BUK});
  if(typeof module!=="undefined"&&module.exports) module.exports=api;
  else root.CEDC_EKSPOR=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(d){
  "use strict";

  const BULAN_NAMA=Object.freeze([
    "Januari","Februari","Maret","April","Mei","Juni",
    "Juli","Agustus","September","Oktober","November","Desember"
  ]);
  const BULAN_SINGKAT=Object.freeze([
    "Jan","Feb","Mar","Apr","Mei","Jun","Jul","Ags","Sep","Okt","Nov","Des"
  ]);
  const UNIT_OPERASIONAL=Object.freeze(["CARU","IRU","IIU","LAU","TEU","QAU"]);
  const MAX_FOTO_PER_KEGIATAN=2;

  const isValidMonth=m=>typeof m==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const labelBulan=ym=>{
    if(!isValidMonth(ym)) return String(ym||"");
    return BULAN_NAMA[Number(ym.slice(5,7))-1]+" "+ym.slice(0,4);
  };
  const fmtTanggalId=iso=>{
    const s=String(iso||"").trim();
    const m=s.match(/^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/);
    if(!m) return s;
    return Number(m[3])+" "+BULAN_NAMA[Number(m[2])-1]+" "+m[1];
  };
  const fmtWibTimestamp=input=>{
    const dt=input instanceof Date?input:(input?new Date(input):new Date());
    const ms=isNaN(dt.getTime())?Date.now():dt.getTime();
    const wib=new Date(ms+7*3600000);
    const dd=wib.getUTCDate();
    const mm=BULAN_SINGKAT[wib.getUTCMonth()];
    const yy=wib.getUTCFullYear();
    const hh=String(wib.getUTCHours()).padStart(2,"0");
    const mn=String(wib.getUTCMinutes()).padStart(2,"0");
    return dd+" "+mm+" "+yy+", "+hh+"."+mn+" WIB";
  };
  const cleanDash=s=>String(s==null?"":s).replace(/[\u2013\u2014]/g,"-");
  const esc=v=>String(v==null?"":v)
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#39;");
  const xmlText=v=>{
    const s=cleanDash(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,"");
    return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  };
  const safeExcelString=v=>{
    let s=cleanDash(v).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,"");
    if(/^[=+\-@\t\r]/.test(s)) s="'"+s;
    return s;
  };
  const isSafeImgSrc=url=>{
    const s=String(url||"").trim();
    if(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return true;
    return /^https:\/\/[^\s"'<>]+$/i.test(s);
  };
  const isSafeDataImg=url=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(String(url||"").trim());
  const isSafeHttpUrl=url=>/^https?:\/\/[^\s"'<>]+$/i.test(String(url||"").trim());
  const fmtPersen=ratio=>{
    if(ratio===null||ratio===undefined||!Number.isFinite(ratio)) return "";
    return Math.round(ratio*100)+"%";
  };
  const statusLabel=comp=>{
    if(comp==="COMPLETE") return "Lengkap";
    if(comp==="PARTIAL") return "Sebagian";
    return "Belum dilaporkan";
  };
  const statusKegiatanLabel=st=>{
    if(st==="done") return "Terlaksana";
    if(st==="cancelled") return "Dibatalkan";
    return "Terjadwal";
  };
  const normPustakaMap=pustaka=>{
    const m=new Map();
    if(!pustaka) return m;
    if(pustaka instanceof Map){
      pustaka.forEach((v,k)=>{
        if(v&&typeof v==="object"){
          const item=d.PUST&&d.PUST.normalisasiItem?d.PUST.normalisasiItem(v):v;
          m.set(String(item.field_id||k),item);
        }
      });
      return m;
    }
    const list=Array.isArray(pustaka)?pustaka:Object.values(pustaka);
    list.forEach(r=>{
      if(!r||typeof r!=="object") return;
      const item=d.PUST&&d.PUST.normalisasiItem?d.PUST.normalisasiItem(r):r;
      if(item.field_id) m.set(String(item.field_id),item);
    });
    return m;
  };
  const instansiUnikDari=peserta=>{
    const seen=new Map();
    (Array.isArray(peserta)?peserta:[]).forEach(p=>{
      if(!p) return;
      const raw=String(p.institution!==undefined?p.institution:(p.instansi||"")).trim();
      const key=raw.toLowerCase().replace(/\s+/g," ");
      if(key&&!seen.has(key)) seen.set(key,raw);
    });
    return Array.from(seen.values());
  };
  const formatExtraNilai=(val,def)=>{
    if(val===null||val===undefined) return "";
    const s=String(val).trim();
    if(!s) return "";
    if(def&&def.field_type==="number"&&def.unit_or_options&&!s.toLowerCase().includes(String(def.unit_or_options).toLowerCase())){
      return s+" "+String(def.unit_or_options).trim();
    }
    return s;
  };

  const isKodePendek=id=>{
    const s=String(id||"").trim();
    if(!s) return false;
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return false;
    return s.length<=20;
  };
  const labelProgramPdf=(name,id)=>{
    const n=cleanDash(name||"").trim(),i=cleanDash(id||"").trim();
    if(n) return isKodePendek(i)&&n!==i?(n+" ("+i+")"):n;
    return isKodePendek(i)?i:"Tanpa program";
  };

  // Ringkasan deterministik 1-2 kalimat tanpa AI (tanpa data privat, tanpa em/en-dash).
  const ringkasKegiatanOtomatis=(act,prog,pustakaMap)=>{
    const a=act||{};
    const pMap=normPustakaMap(pustakaMap);
    const st=String(a.status||"scheduled");
    const statusKata=st==="done"?"terlaksana":(st==="cancelled"?"dibatalkan":"terjadwal");
    const rawDate=st==="done"?(a.actual_date||a.actual||a.scheduled_date||a.day):(a.scheduled_date||a.day);
    const tgl=fmtTanggalId(rawDate);
    let kalimat1="Kegiatan "+statusKata;
    if(tgl) kalimat1+=" pada "+tgl;
    const pName=prog?(prog.name||prog.program_name||""):"";
    const pId=prog?(prog.program_id||prog.id||""):(a.program_id||a.program||"");
    if(pName){
      kalimat1+=" sebagai bagian dari program "+labelProgramPdf(pName,pId);
    }
    const pesertaList=Array.isArray(a.peserta)?a.peserta:[];
    const jmlPeserta=Number.isFinite(a.jumlahPeserta)?a.jumlahPeserta:pesertaList.length;
    const unikInstansi=Array.isArray(a.instansiUnik)?a.instansiUnik:instansiUnikDari(pesertaList);
    const rawFak=Array.isArray(a.fakultas)?a.fakultas:(a.fakultas_sasaran?String(a.fakultas_sasaran).split(",").map(x=>x.trim()).filter(Boolean):[]);
    const bagianDetail=[];
    if(jmlPeserta>0){
      let teks="melibatkan "+jmlPeserta+" peserta eksternal";
      if(unikInstansi.length>0) teks+=" dari "+unikInstansi.length+" institusi";
      bagianDetail.push(teks);
    }
    if(rawFak.length>0){
      bagianDetail.push("menyasar fakultas "+rawFak.join(", "));
    }
    if(bagianDetail.length>0){
      kalimat1+=", "+bagianDetail.join(" dan ");
    }
    kalimat1+=".";

    // Ambil maksimal 3 isian tambahan non-privat dari pustaka resmi.
    const extrasObj=(a.extras&&typeof a.extras==="object"&&!Array.isArray(a.extras))?a.extras:{};
    const ekstraParts=[];
    Object.keys(extrasObj).forEach(fid=>{
      if(ekstraParts.length>=3) return;
      const def=pMap.get(fid);
      if(!def||def.is_private) return;
      const teksVal=formatExtraNilai(extrasObj[fid],def);
      if(!teksVal) return;
      ekstraParts.push(cleanDash(def.label)+": "+cleanDash(teksVal));
    });
    if(ekstraParts.length>0){
      return kalimat1+" Rincian tambahan: "+ekstraParts.join("; ")+".";
    }
    return kalimat1;
  };

  const susunDataEkspor=(snapshot,opts={})=>{
    if(!snapshot||typeof snapshot!=="object") throw new Error("Snapshot data tidak valid.");
    const month=String(opts.month||"").trim();
    if(!isValidMonth(month)) throw new Error("Bulan laporan harus berformat YYYY-MM.");
    const rawUnit=String(opts.unit||"").trim().toUpperCase();
    const isAll=rawUnit==="ALL"||rawUnit==="SEMUA";
    if(!rawUnit) throw new Error("Unit ekspor wajib dipilih.");
    const includePrivate=opts.includePrivate===true;
    const generatedAt=fmtWibTimestamp(opts.generatedAt||new Date());
    const ringkasanEksekutif=opts.ringkasanEksekutif
      ?cleanDash(String(opts.ringkasanEksekutif)).replace(/\r\n/g,"\n").trim().slice(0,1200)
      :"";

    const pustakaMap=normPustakaMap(opts.pustaka||snapshot.pustaka);
    const allUnits=Array.isArray(snapshot.units)?snapshot.units:[];
    const unitNameMap=new Map();
    allUnits.forEach(u=>{if(u&&u.unit_id) unitNameMap.set(u.unit_id,u.unit_name||u.unit_id);});

    const unitList=isAll
      ?(allUnits.filter(u=>u&&u.active!==false&&u.unit_id!=="CEDC").map(u=>u.unit_id))
      :[rawUnit];
    const activeUnits=unitList.length?unitList:(isAll?UNIT_OPERASIONAL.slice():[rawUnit]);
    const unitSet=new Set(activeUnits);

    const allPrograms=Array.isArray(snapshot.programs)?snapshot.programs:[];
    const progMap=new Map();
    allPrograms.forEach(p=>{if(p&&p.program_id) progMap.set(p.program_id,p);});

    const allActivities=Array.isArray(snapshot.activities)?snapshot.activities:[];
    const allReports=Array.isArray(snapshot.reports)?snapshot.reports:[];
    const allPeserta=Array.isArray(snapshot.pesertaEksternal)?snapshot.pesertaEksternal:[];
    const allBukti=Array.isArray(snapshot.buktiKegiatan)?snapshot.buktiKegiatan:(Array.isArray(snapshot.bukti)?snapshot.bukti:[]);
    const allExtras=Array.isArray(snapshot.activityExtras)?snapshot.activityExtras:(Array.isArray(snapshot.extras)?snapshot.extras:[]);

    const pesertaByAct=new Map();
    allPeserta.forEach(p=>{
      if(!p||!p.activity_id) return;
      let arr=pesertaByAct.get(p.activity_id);
      if(!arr){arr=[];pesertaByAct.set(p.activity_id,arr);}
      arr.push(p);
    });
    const buktiByAct=new Map();
    allBukti.forEach(b=>{
      if(!b||!b.activity_id||b.status==="deleted") return;
      let arr=buktiByAct.get(b.activity_id);
      if(!arr){arr=[];buktiByAct.set(b.activity_id,arr);}
      arr.push(b);
    });
    const extrasByAct=new Map();
    allExtras.forEach(x=>{
      if(!x||!x.activity_id||!x.field_id) return;
      let obj=extrasByAct.get(x.activity_id);
      if(!obj){obj={};extrasByAct.set(x.activity_id,obj);}
      if(x.value!==null&&x.value!==undefined&&String(x.value).trim()!==""){
        obj[x.field_id]=String(x.value).trim();
      }
    });

    // Program aktif/wajib/punya laporan/punya kegiatan di bulan tersebut.
    const actRowsJ=d.J&&d.J.kegiatanBaris?allActivities.map(d.J.kegiatanBaris):[];
    const selectedPrograms=allPrograms.filter(p=>{
      if(!p||!unitSet.has(p.unit_id)) return false;
      const hasReport=allReports.some(r=>r.program_id===p.program_id&&r.report_month===month);
      if(hasReport) return true;
      if(p.status!=="active") return false;
      const hasAct=allActivities.some(a=>
        a.program_id===p.program_id&&
        a.unit_id===p.unit_id&&
        a.published!==false&&a.published!=="FALSE"&&
        a.classification!=="draft"&&
        ((a.status==="done"?(a.actual_date||"").slice(0,7):(a.scheduled_date||"").slice(0,7))===month)
      );
      if(hasAct) return true;
      if(d.J&&typeof d.J.aktif==="function"){
        const kCount=d.J.kegiatanDi(actRowsJ,p.program_id,month).length;
        return d.J.aktif(d.J.dariBaris(p),month,{kegiatan:kCount,laporan:hasReport});
      }
      return true;
    }).sort((a,b)=>{
      if(a.unit_id!==b.unit_id) return a.unit_id<b.unit_id?-1:1;
      return a.program_id<b.program_id?-1:(a.program_id>b.program_id?1:0);
    });

    const indikator=[];
    const reportSavedByProg=new Set();
    selectedPrograms.forEach(p=>{
      const report=allReports.find(r=>r.program_id===p.program_id&&r.report_month===month)||null;
      if(report) reportSavedByProg.add(p.program_id);
      let rows=[];
      if(d.BI&&typeof d.BI.rollup==="function"){
        rows=d.BI.rollup(snapshot,p,month,report);
      }
      rows.forEach((m,idx)=>{
        const ind=m.indicator||{};
        const method=String(ind.method||"MANUAL").toUpperCase();
        const methodLabel=d.IND&&typeof d.IND.labelMetode==="function"?d.IND.labelMetode(method):method;
        const isUtama=d.IND&&typeof d.IND.utama==="function"?d.IND.utama(idx):idx===0;
        indikator.push({
          unit_id:p.unit_id,
          unit_name:unitNameMap.get(p.unit_id)||p.unit_id,
          program_id:p.program_id,
          program_name:cleanDash(p.name||p.program_id),
          report_saved:!!report,
          indicator_id:ind.indicator_id||"",
          indicator_name:cleanDash(ind.name||""),
          definition:cleanDash(ind.definition||""),
          unit_measure:cleanDash(ind.unit_measure||""),
          method,
          method_label:cleanDash(methodLabel),
          utama:!!isUtama,
          target:m.target===undefined?null:m.target,
          actual:m.actual===undefined?null:m.actual,
          stage:cleanDash(m.stage||""),
          zero:!!m.zero,
          completeness:m.completeness||"NOT_REPORTED",
          status_label:statusLabel(m.completeness||"NOT_REPORTED"),
          ratio:m.ratio===undefined?null:m.ratio,
          ratio_pct:fmtPersen(m.ratio),
          unik_items:Array.isArray(m.unikItems)?m.unikItems.slice():[]
        });
      });
    });

    // Kegiatan terlaksana di bulan tersebut (atau termasuk terjadwal bila diminta eksplisit).
    const includeScheduled=opts.includeScheduled===true;
    const rawActs=allActivities.filter(a=>{
      if(!a||!unitSet.has(a.unit_id)) return false;
      const pub=a.published===true||a.published==="TRUE";
      if(!pub||a.classification==="draft") return false;
      if(a.status==="done"){
        return String(a.actual_date||"").slice(0,7)===month;
      }
      if(includeScheduled&&a.status==="scheduled"){
        return String(a.scheduled_date||"").slice(0,7)===month;
      }
      return false;
    }).sort((a,b)=>{
      const da=a.status==="done"?(a.actual_date||a.scheduled_date):(a.scheduled_date||"");
      const db=b.status==="done"?(b.actual_date||b.scheduled_date):(b.scheduled_date||"");
      if(da!==db) return da<db?-1:1;
      if((a.start_wib||"")!==(b.start_wib||"")) return (a.start_wib||"")<(b.start_wib||"")?-1:1;
      return String(a.title||"").localeCompare(String(b.title||""));
    });

    const kegiatan=rawActs.map(a=>{
      const prog=a.program_id?progMap.get(a.program_id)||null:null;
      const pesertaRows=pesertaByAct.get(a.activity_id)||[];
      const instansiUnik=instansiUnikDari(pesertaRows);
      const fakultas=a.fakultas_sasaran?String(a.fakultas_sasaran).split(",").map(x=>x.trim()).filter(Boolean):[];
      const rawExtras=extrasByAct.get(a.activity_id)||{};
      const publicExtrasObj={};
      const publicExtras=[];
      const allExtrasList=[];
      Object.keys(rawExtras).forEach(fid=>{
        const def=pustakaMap.get(fid);
        if(!def) return; // Konservatif: field tidak dikenal tidak dibocorkan.
        const val=rawExtras[fid];
        const formatted=formatExtraNilai(val,def);
        if(!formatted) return;
        const entry={field_id:fid,label:cleanDash(def.label||fid),value:cleanDash(formatted),is_private:!!def.is_private};
        if(!def.is_private){
          publicExtrasObj[fid]=val;
          publicExtras.push(entry);
        }
        if(includePrivate||!def.is_private){
          allExtrasList.push(entry);
        }
      });

      const ringkasan=ringkasKegiatanOtomatis({
        ...a,
        peserta:pesertaRows,
        jumlahPeserta:pesertaRows.length,
        instansiUnik,
        fakultas,
        extras:publicExtrasObj
      },prog,pustakaMap);

      const buktiAct=buktiByAct.get(a.activity_id)||[];
      const foto=[];
      if(includePrivate){
        buktiAct.forEach(b=>{
          if(foto.length>=MAX_FOTO_PER_KEGIATAN) return;
          if(b.category!=="foto") return;
          const thumb=String(b.thumb_data||b.thumbData||"").trim();
          const url=String(b.drive_url||b.driveUrl||"").trim();
          if(isSafeDataImg(thumb)||isSafeHttpUrl(url)){
            foto.push({
              fileName:cleanDash(b.file_name||b.fileName||"Foto kegiatan"),
              mimeType:b.mime_type||b.mimeType||"image/jpeg",
              thumbData:isSafeDataImg(thumb)?thumb:"",
              driveUrl:isSafeHttpUrl(url)?url:""
            });
          }
        });
      }

      return {
        activity_id:a.activity_id,
        unit_id:a.unit_id,
        unit_name:unitNameMap.get(a.unit_id)||a.unit_id,
        program_id:a.program_id||"",
        program_name:prog?cleanDash(prog.name||prog.program_id):"",
        title:cleanDash(a.title||""),
        status:a.status,
        status_label:statusKegiatanLabel(a.status),
        date:a.status==="done"?(a.actual_date||a.scheduled_date||""):(a.scheduled_date||""),
        date_label:fmtTanggalId(a.status==="done"?(a.actual_date||a.scheduled_date||""):(a.scheduled_date||"")),
        start_wib:a.start_wib||"",
        end_wib:a.end_wib||"",
        location:cleanDash(a.location||""),
        fakultas,
        jumlahPeserta:pesertaRows.length,
        instansiUnik,
        jumlahInstansiUnik:instansiUnik.length,
        ringkasan,
        publicExtras,
        extras:allExtrasList,
        buktiCount:buktiAct.length,
        foto,
        driveFolderUrl:includePrivate&&isSafeHttpUrl(a.drive_folder_url)?String(a.drive_folder_url).trim():"",
        kendala:includePrivate?cleanDash(a.kendala||""):"",
        tindakLanjut:includePrivate?cleanDash(a.tindak_lanjut||""):"",
        peserta:includePrivate?pesertaRows.map(p=>({
          nama:cleanDash(p.full_name||""),
          instansi:cleanDash(p.institution||""),
          jabatan:cleanDash(p.role_title||"")
        })):[]
      };
    });

    const stats={
      programs:selectedPrograms.length,
      indicators:indikator.length,
      activities:kegiatan.length,
      participants:kegiatan.reduce((s,k)=>s+k.jumlahPeserta,0)
    };

    // ===== Tabel Excel yang DISANITASI KERAS (ZERO PII / ZERO data privat) =====
    const ringkasanRows=activeUnits.map(uid=>{
      const uProgs=selectedPrograms.filter(p=>p.unit_id===uid);
      const uReports=uProgs.filter(p=>reportSavedByProg.has(p.program_id)).length;
      const uInds=indikator.filter(i=>i.unit_id===uid);
      const uActs=kegiatan.filter(k=>k.unit_id===uid);
      const uPeserta=uActs.reduce((s,k)=>s+k.jumlahPeserta,0);
      const uInstSet=new Set();
      uActs.forEach(k=>k.instansiUnik.forEach(ins=>uInstSet.add(ins.toLowerCase().replace(/\s+/g," "))));
      return [
        uid,
        cleanDash(unitNameMap.get(uid)||uid),
        month,
        uProgs.length,
        uReports,
        uInds.length,
        uInds.filter(i=>i.completeness==="COMPLETE").length,
        uInds.filter(i=>i.completeness==="PARTIAL").length,
        uInds.filter(i=>i.completeness==="NOT_REPORTED").length,
        uActs.length,
        uPeserta,
        uInstSet.size
      ];
    });
    if(activeUnits.length>1){
      const allInstSet=new Set();
      kegiatan.forEach(k=>k.instansiUnik.forEach(ins=>allInstSet.add(ins.toLowerCase().replace(/\s+/g," "))));
      ringkasanRows.push([
        "SEMUA",
        "Total Semua Unit",
        month,
        stats.programs,
        reportSavedByProg.size,
        stats.indicators,
        indikator.filter(i=>i.completeness==="COMPLETE").length,
        indikator.filter(i=>i.completeness==="PARTIAL").length,
        indikator.filter(i=>i.completeness==="NOT_REPORTED").length,
        stats.activities,
        stats.participants,
        allInstSet.size
      ]);
    }

    const perKegiatanRows=kegiatan.map((k,idx)=>[
      idx+1,
      k.unit_id,
      k.date,
      k.title,
      k.program_name?(k.program_name+" ("+k.program_id+")"):(k.program_id||"Tanpa program"),
      k.status_label,
      k.fakultas.join(", "),
      k.jumlahPeserta,
      k.jumlahInstansiUnik,
      k.instansiUnik.join(", "),
      k.ringkasan,
      k.publicExtras.map(e=>e.label+": "+e.value).join("; ")
    ]);

    const perIndikatorRows=indikator.map(i=>[
      i.unit_id,
      i.program_id,
      i.program_name,
      i.indicator_id,
      i.indicator_name,
      i.utama?"Ya":"Tidak",
      i.definition,
      i.method_label,
      i.unit_measure,
      i.target,
      i.actual,
      i.stage,
      i.ratio!==null?Math.round(i.ratio*100):null,
      i.status_label,
      i.unik_items.join(", ")
    ]);

    const excel={
      ringkasan:{
        name:"Ringkasan",
        headers:["Unit","Nama Unit","Bulan","Program Aktif","Laporan Tersimpan","Total Indikator","Indikator Lengkap","Indikator Sebagian","Belum Dilaporkan","Kegiatan Terlaksana","Jumlah Peserta Eksternal","Jumlah Institusi Unik"],
        rows:ringkasanRows,
        widths:[10,28,11,14,17,15,17,17,17,19,22,20]
      },
      perKegiatan:{
        name:"Per Kegiatan",
        headers:["No","Unit","Tanggal","Judul Kegiatan","Program","Status","Fakultas Sasaran","Jumlah Peserta Eksternal","Jumlah Institusi Unik","Daftar Institusi","Ringkasan","Isian Tambahan Publik"],
        rows:perKegiatanRows,
        widths:[6,9,12,32,28,14,20,22,20,28,50,32]
      },
      perIndikator:{
        name:"Per Indikator",
        headers:["Unit","Kode Program","Nama Program","Kode Indikator","Indikator","Utama","Arti Indikator","Cara Pengisian","Satuan","Target","Realisasi","Tahapan","Persen (%)","Status Laporan","Sumber Unik"],
        rows:perIndikatorRows,
        widths:[9,14,26,16,28,8,34,26,13,10,11,18,12,17,28]
      }
    };

    return {
      unit:isAll?"ALL":rawUnit,
      unitName:isAll?"Semua Unit CEDC":cleanDash(unitNameMap.get(rawUnit)||rawUnit),
      month,
      monthLabel:labelBulan(month),
      generatedAt,
      includePrivate,
      ringkasanEksekutif,
      stats,
      programs:selectedPrograms.map(p=>({
        program_id:p.program_id,
        unit_id:p.unit_id,
        name:cleanDash(p.name||p.program_id),
        report_saved:reportSavedByProg.has(p.program_id)
      })),
      indikator,
      kegiatan,
      excel
    };
  };

  const renderTeksBernomorPdf=rawText=>{
    const clean=cleanDash(String(rawText==null?"":rawText)).replace(/\r\n?/g,"\n").trim();
    if(!clean) return "";
    const lines=clean.split("\n").map(l=>l.replace(/\s+$/,""));
    const items=[];
    const intro=[];
    let cur=null;
    lines.forEach(line=>{
      const trimmed=line.trim();
      if(!trimmed) return;
      const m=trimmed.match(/^(\d+)\.\s+(.*)$/);
      if(m){
        cur=[m[2].trim()];
        items.push(cur);
      }else if(cur){
        cur.push(trimmed);
      }else{
        intro.push(trimmed);
      }
    });
    if(items.length){
      const introHtml=intro.length?'<div class="meta-pre">'+intro.map(esc).join("<br>")+"</div>":"";
      const listHtml='<ol class="meta-list">'+items.map(parts=>"<li>"+parts.filter(Boolean).map(esc).join("<br>")+"</li>").join("")+"</ol>";
      return introHtml+listHtml;
    }
    const nonEmpty=lines.map(l=>l.trim()).filter(Boolean);
    if(nonEmpty.length>1){
      return '<div class="meta-pre">'+nonEmpty.map(esc).join("<br>")+"</div>";
    }
    return " "+esc(nonEmpty[0]||"");
  };

  const buatHtmlPdf=data=>{
    if(!data||typeof data!=="object") throw new Error("Data ekspor PDF tidak valid.");
    const st=data.stats||{programs:0,indicators:0,activities:0,participants:0};
    const indikator=Array.isArray(data.indikator)?data.indikator:[];
    const kegiatan=Array.isArray(data.kegiatan)?data.kegiatan:[];

    let progGrpIdx=-1;
    const indRowsHtml=indikator.length?indikator.map((i,idx)=>{
      const sameProg=idx>0&&indikator[idx-1].program_id===i.program_id;
      if(!sameProg) progGrpIdx++;
      const grpCls=(progGrpIdx%2===1?"grp-even":"grp-odd")+(sameProg?" tr-group-cont":" tr-group-start");
      const utamaBadge=i.utama?' <span class="badge badge-utama">Utama</span>':"";
      const realisasi=i.method==="STAGE"?(i.stage?esc(i.stage):""):(i.actual!==null&&i.actual!==undefined?esc(String(i.actual)+(i.unit_measure?" "+i.unit_measure:"")):"");
      const targetStr=i.method==="STAGE"?"":(i.target!==null&&i.target!==undefined?esc(String(i.target)+(i.unit_measure?" "+i.unit_measure:"")):"");
      const cls=i.completeness==="COMPLETE"?"st-ok":(i.completeness==="PARTIAL"?"st-part":"st-miss");
      const unikInfo=i.unik_items&&i.unik_items.length?'<div class="sub">'+esc("Rincian unik: "+i.unik_items.join(", "))+"</div>":"";
      const progSub=isKodePendek(i.program_id)?'<div class="sub">'+esc(i.program_id)+"</div>":"";
      const progCell=sameProg
        ?'<td class="prog-cell prog-cont"></td>'
        :'<td class="prog-cell"><strong>'+esc(i.program_name)+"</strong>"+progSub+"</td>";
      return '<tr class="'+grpCls+'">'+
        progCell+
        "<td><strong>"+esc(i.indicator_name)+"</strong>"+utamaBadge+unikInfo+"</td>"+
        "<td class=\"small\">"+esc(i.definition)+"</td>"+
        "<td class=\"small\">"+esc(i.method_label)+"</td>"+
        "<td class=\"num\">"+targetStr+"</td>"+
        "<td class=\"num\">"+realisasi+"</td>"+
        "<td class=\"num\">"+esc(i.ratio_pct)+"</td>"+
        "<td><span class=\"pill "+cls+"\">"+esc(i.status_label)+"</span></td>"+
      "</tr>";
    }).join("")
    :'<tr><td colspan="8" class="empty">Belum ada indikator program aktif untuk periode ini.</td></tr>';

    const kegHtml=kegiatan.length?kegiatan.map((k,idx)=>{
      const progText=labelProgramPdf(k.program_name,k.program_id);
      const ringkasPdf="Kegiatan "+cleanDash(String(k.status_label||"terlaksana").toLowerCase())+
        (k.date_label?" pada "+cleanDash(k.date_label):"")+
        (k.program_name?" sebagai bagian dari program "+progText:"")+".";
      const metaParts=[];
      if(k.jumlahPeserta>0){
        let pText=k.jumlahPeserta+" peserta eksternal";
        if(k.instansiUnik&&k.instansiUnik.length) pText+=" ("+k.instansiUnik.join(", ")+")";
        metaParts.push("<div><strong>Peserta eksternal:</strong> "+esc(pText)+"</div>");
      }
      if(k.fakultas&&k.fakultas.length){
        metaParts.push("<div><strong>Fakultas sasaran:</strong> "+esc(k.fakultas.join(", "))+"</div>");
      }
      if(k.location){
        metaParts.push("<div><strong>Lokasi:</strong> "+esc(k.location)+"</div>");
      }
      const isBernomorExtra=e=>d.PUST&&typeof d.PUST.adalahBernomor==="function"?d.PUST.adalahBernomor(e.field_id):(e.field_id==="hasil_kesepakatan");
      const allEx=Array.isArray(k.extras)?k.extras:[];
      const inlineExtras=allEx.filter(e=>!isBernomorExtra(e));
      const blockExtras=allEx.filter(e=>isBernomorExtra(e));
      if(inlineExtras.length){
        metaParts.push("<div><strong>Rincian tambahan:</strong> "+inlineExtras.map(e=>esc(e.label+": "+e.value)).join("; ")+"</div>");
      }
      blockExtras.forEach(e=>{
        const body=renderTeksBernomorPdf(e.value);
        if(body) metaParts.push('<div class="meta-block"><strong>'+esc(e.label)+":</strong>"+body+"</div>");
      });
      if(k.kendala){
        const body=renderTeksBernomorPdf(k.kendala);
        if(body) metaParts.push('<div class="meta-block"><strong>Kendala:</strong>'+body+"</div>");
      }
      if(k.tindakLanjut){
        const body=renderTeksBernomorPdf(k.tindakLanjut);
        if(body) metaParts.push('<div class="meta-block"><strong>Tindak lanjut:</strong>'+body+"</div>");
      }
      const fotoList=(Array.isArray(k.foto)?k.foto:[]).slice(0,MAX_FOTO_PER_KEGIATAN);
      const fotoHtml=fotoList.length?'<div class="foto-grid">'+fotoList.map(f=>{
        if(f.thumbData&&isSafeImgSrc(f.thumbData)){
          return '<figure class="foto-box"><img src="'+esc(f.thumbData)+'" alt="'+esc(f.fileName)+'"><figcaption>'+esc(f.fileName)+"</figcaption></figure>";
        }
        if(f.driveUrl&&isSafeHttpUrl(f.driveUrl)){
          return '<div class="foto-link"><a href="'+esc(f.driveUrl)+'">Lihat foto: '+esc(f.fileName)+"</a></div>";
        }
        return "";
      }).join("")+"</div>":"";
      const folderHtml=(k.driveFolderUrl&&isSafeHttpUrl(k.driveFolderUrl))
        ?'<div class="drive-link"><a href="'+esc(k.driveFolderUrl)+'">Buka folder bukti Drive</a></div>':"";
      return '<article class="act-card">'+
        '<div class="act-head">'+
          '<div><span class="act-no">'+(idx+1)+'.</span> <strong>'+esc(k.title)+'</strong></div>'+
          '<div class="act-date">'+esc(k.date_label||k.date)+"</div>"+
        "</div>"+
        '<div class="act-prog">'+esc(progText)+"</div>"+
        '<p class="act-summary">'+esc(ringkasPdf)+"</p>"+
        (metaParts.length?'<div class="act-meta">'+metaParts.join("")+"</div>":"")+
        fotoHtml+
        folderHtml+
      "</article>";
    }).join("")
    :'<p class="empty">Belum ada kegiatan terlaksana pada periode ini.</p>';

    const pesertaLampiran=[];
    kegiatan.forEach(k=>{
      (Array.isArray(k.peserta)?k.peserta:[]).forEach(p=>{
        pesertaLampiran.push({
          kegiatan:k.title,
          nama:p.nama||"",
          instansi:p.instansi||"",
          jabatan:p.jabatan||""
        });
      });
    });

    const ringkasanRaw=data.ringkasanEksekutif
      ?cleanDash(String(data.ringkasanEksekutif)).replace(/\r\n/g,"\n").trim().slice(0,1200)
      :"";
    const ringkasanParas=ringkasanRaw
      ?ringkasanRaw.split(/\n+/).map(p=>p.trim()).filter(Boolean)
      :[];
    const execSummaryHtml=ringkasanParas.length
      ?'<section class="exec-summary">'+
        "<h2>Ringkasan Eksekutif</h2>"+
        ringkasanParas.map(p=>"<p>"+esc(p)+"</p>").join("")+
      "</section>\n"
      :"";

    let pesGrpIdx=-1;
    const lampiranHtml=pesertaLampiran.length
      ?'<section class="page-break">'+
        "<h2>3. Lampiran Daftar Peserta Eksternal</h2>"+
        '<p class="note">Daftar ini hanya memuat nama lengkap, instansi, dan jabatan tanpa nomor telepon atau alamat email.</p>'+
        '<table class="data-table grouped">'+
          "<thead><tr><th style=\"width:36px\">No</th><th>Kegiatan</th><th>Nama Lengkap</th><th>Instansi</th><th>Jabatan</th></tr></thead>"+
          "<tbody>"+pesertaLampiran.map((p,i)=>{
            const sameAct=i>0&&pesertaLampiran[i-1].kegiatan===p.kegiatan;
            if(!sameAct) pesGrpIdx++;
            const grpCls=(pesGrpIdx%2===1?"grp-even":"grp-odd")+(sameAct?" tr-group-cont":" tr-group-start");
            const actCell=sameAct?'<td class="prog-cell prog-cont"></td>':'<td class="prog-cell">'+esc(p.kegiatan)+"</td>";
            return '<tr class="'+grpCls+'"><td class="num">'+(i+1)+"</td>"+actCell+"<td>"+esc(p.nama)+"</td><td>"+esc(p.instansi)+"</td><td>"+esc(p.jabatan)+"</td></tr>";
          }).join("")+"</tbody>"+
        "</table>"+
      "</section>"
      :'<section class="sec-simple">'+
        "<h2>3. Lampiran Daftar Peserta Eksternal</h2>"+
        '<p class="empty">Tidak ada peserta eksternal yang tercatat pada periode ini.</p>'+
      "</section>";

    return "<!doctype html>\n"+
      '<html lang="id">\n<head>\n<meta charset="utf-8">\n'+
      "<title>Laporan CEDC "+esc(data.unit)+" "+esc(data.month)+"</title>\n"+
      "<style>\n"+
      "@page{size:A4;margin:13mm 12mm 14mm 12mm;}\n"+
      "*{box-sizing:border-box;}\n"+
      "body{margin:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:1.4;color:#1f2937;background:#ffffff;}\n"+
      ".hdr{border-top:5px solid #166534;padding:10px 0 12px 0;border-bottom:1.5px solid #bbf7d0;margin-bottom:12px;}\n"+
      ".org{font-size:9px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#166534;}\n"+
      "h1{margin:4px 0 4px 0;font-size:18px;color:#14532d;line-height:1.2;}\n"+
      ".hdr-meta{font-size:10px;color:#4b5563;}\n"+
      ".hdr-meta span{margin-right:12px;}\n"+
      ".kpi-strip{display:table;width:100%;border-collapse:separate;border-spacing:6px 0;margin:0 -6px 14px -6px;}\n"+
      ".kpi{display:table-cell;width:25%;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:8px 10px;text-align:left;}\n"+
      ".kpi-val{font-size:18px;font-weight:700;color:#14532d;line-height:1.1;}\n"+
      ".kpi-lbl{font-size:9px;color:#374151;margin-top:2px;}\n"+
      ".exec-summary{background:#f0fdf4;border:1px solid #bbf7d0;border-left:4px solid #166534;border-radius:6px;padding:9px 12px;margin:0 0 12px 0;break-inside:avoid;page-break-inside:avoid;}\n"+
      ".exec-summary h2{margin:0 0 5px 0;font-size:11.5px;color:#14532d;border:none;padding:0;}\n"+
      ".exec-summary p{margin:0 0 5px 0;font-size:9.8px;line-height:1.45;color:#1f2937;}\n"+
      ".exec-summary p:last-child{margin-bottom:0;}\n"+
      "h2{margin:14px 0 6px 0;font-size:13px;color:#14532d;border-bottom:1px solid #d1d5db;padding-bottom:3px;}\n"+
      ".data-table{width:100%;border-collapse:collapse;font-size:9px;margin-bottom:8px;}\n"+
      ".data-table th{background:#166534;color:#ffffff;font-weight:700;text-align:left;padding:5px 6px;border:1px solid #14532d;}\n"+
      ".data-table td{padding:5px 6px;border:1px solid #d1d5db;vertical-align:top;}\n"+
      ".data-table:not(.grouped) tbody tr:nth-child(even){background:#f9fafb;}\n"+
      ".data-table.grouped tbody tr.grp-odd{background:#ffffff;}\n"+
      ".data-table.grouped tbody tr.grp-even{background:#f8fafc;}\n"+
      ".data-table.grouped tbody tr.tr-group-start td{border-top:1.5px solid #9ca3af;}\n"+
      ".data-table.grouped tbody tr.tr-group-cont td.prog-cont{border-top-color:transparent;}\n"+
      ".num{text-align:right;white-space:nowrap;}\n"+
      ".small{font-size:8.5px;color:#374151;}\n"+
      ".sub{font-size:8px;color:#6b7280;margin-top:2px;}\n"+
      ".badge{display:inline-block;font-size:7.5px;font-weight:700;padding:1px 5px;border-radius:9px;vertical-align:middle;}\n"+
      ".badge-utama{background:#dcfce7;color:#166534;border:1px solid #86efac;}\n"+
      ".pill{display:inline-block;font-size:8px;font-weight:700;padding:2px 6px;border-radius:9px;white-space:nowrap;}\n"+
      ".st-ok{background:#dcfce7;color:#166534;}\n"+
      ".st-part{background:#fef3c7;color:#92400e;}\n"+
      ".st-miss{background:#f3f4f6;color:#4b5563;}\n"+
      ".act-card{border:1px solid #d1d5db;border-left:4px solid #166534;border-radius:5px;padding:8px 10px;margin-bottom:9px;break-inside:avoid;page-break-inside:avoid;background:#ffffff;}\n"+
      ".act-head{display:table;width:100%;font-size:10.5px;color:#111827;}\n"+
      ".act-head>div{display:table-cell;vertical-align:top;}\n"+
      ".act-no{color:#166534;font-weight:700;}\n"+
      ".act-date{text-align:right;white-space:nowrap;font-size:9.5px;color:#374151;font-weight:700;}\n"+
      ".act-prog{font-size:8.5px;color:#166534;font-weight:700;margin-top:2px;}\n"+
      ".act-summary{margin:5px 0;font-size:9.5px;color:#1f2937;}\n"+
      ".act-meta{font-size:8.8px;color:#374151;background:#f8fafc;border-radius:4px;padding:5px 7px;margin-top:4px;}\n"+
      ".act-meta>div{margin-bottom:3px;}\n"+
      ".act-meta>div:last-child{margin-bottom:0;}\n"+
      ".meta-list{margin:2px 0 2px 16px;padding:0;}\n"+
      ".meta-list li{margin:1px 0;line-height:1.4;}\n"+
      ".meta-pre{margin-top:2px;line-height:1.4;}\n"+
      ".foto-grid{margin-top:6px;}\n"+
      ".foto-box{display:inline-block;margin:0 8px 4px 0;vertical-align:top;width:190px;border:1px solid #e5e7eb;padding:3px;border-radius:4px;background:#ffffff;}\n"+
      ".foto-box img{display:block;width:100%;height:110px;object-fit:cover;border-radius:2px;}\n"+
      ".foto-box figcaption{font-size:7.5px;color:#6b7280;margin-top:2px;word-break:break-word;}\n"+
      ".foto-link{font-size:8.5px;margin-top:3px;}\n"+
      ".drive-link{margin-top:5px;font-size:9px;font-weight:700;}\n"+
      "a{color:#166534;text-decoration:underline;}\n"+
      ".empty{color:#6b7280;font-style:italic;padding:6px 0;}\n"+
      ".note{font-size:8.5px;color:#4b5563;margin:0 0 6px 0;}\n"+
      ".page-break{page-break-before:always;break-before:page;}\n"+
      ".sec-simple{margin-top:12px;}\n"+
      ".ftr{margin-top:14px;border-top:1px solid #e5e7eb;padding-top:6px;font-size:8px;color:#6b7280;}\n"+
      "</style>\n</head>\n<body>\n"+
      '<header class="hdr">'+
        '<div class="org">Pusat Pengembangan Karir dan Kewirausahaan (CEDC) - Universitas Prima Indonesia</div>'+
        "<h1>Laporan Bulanan Unit "+esc(data.unit)+"</h1>"+
        '<div class="hdr-meta">'+
          "<span><strong>Unit:</strong> "+esc(data.unitName)+"</span>"+
          "<span><strong>Periode:</strong> "+esc(data.monthLabel||labelBulan(data.month))+"</span>"+
          "<span><strong>Dicetak:</strong> "+esc(data.generatedAt||fmtWibTimestamp())+"</span>"+
        "</div>"+
      "</header>\n"+
      execSummaryHtml+
      '<section class="kpi-strip">'+
        '<div class="kpi"><div class="kpi-val">'+esc(String(st.programs))+'</div><div class="kpi-lbl">Program Aktif</div></div>'+
        '<div class="kpi"><div class="kpi-val">'+esc(String(st.indicators))+'</div><div class="kpi-lbl">Indikator Dipantau</div></div>'+
        '<div class="kpi"><div class="kpi-val">'+esc(String(st.activities))+'</div><div class="kpi-lbl">Kegiatan Terlaksana</div></div>'+
        '<div class="kpi"><div class="kpi-val">'+esc(String(st.participants))+'</div><div class="kpi-lbl">Peserta Eksternal</div></div>'+
      "</section>\n"+
      "<section>"+
        "<h2>1. Capaian Indikator Program</h2>"+
        '<table class="data-table grouped">'+
          "<thead><tr>"+
            "<th style=\"width:16%\">Program</th>"+
            "<th style=\"width:19%\">Indikator</th>"+
            "<th style=\"width:20%\">Arti Indikator</th>"+
            "<th style=\"width:14%\">Cara Pengisian</th>"+
            "<th style=\"width:8%\">Target</th>"+
            "<th style=\"width:9%\">Realisasi</th>"+
            "<th style=\"width:5%\">%</th>"+
            "<th style=\"width:9%\">Status</th>"+
          "</tr></thead>"+
          "<tbody>"+indRowsHtml+"</tbody>"+
        "</table>"+
      "</section>\n"+
      "<section>"+
        "<h2>2. Daftar Kegiatan Terlaksana</h2>"+
        kegHtml+
      "</section>\n"+
      lampiranHtml+
      '\n<footer class="ftr">Dokumen ini disusun otomatis oleh Portal Program Kerja CEDC UNPRI. Lampiran peserta tidak memuat nomor telepon atau alamat email.</footer>\n'+
      "</body>\n</html>";
  };

  // ===== Generator .xlsx murni tanpa pustaka luar (PKZIP STORE + OOXML inlineStr) =====
  const CRC_TABLE=(()=>{
    const tbl=new Uint32Array(256);
    for(let i=0;i<256;i++){
      let c=i;
      for(let j=0;j<8;j++) c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);
      tbl[i]=c>>>0;
    }
    return tbl;
  })();
  const crc32=bytes=>{
    let c=0xFFFFFFFF;
    for(let i=0;i<bytes.length;i++) c=CRC_TABLE[(c^bytes[i])&0xFF]^(c>>>8);
    return (c^0xFFFFFFFF)>>>0;
  };
  const utf8Bytes=str=>{
    const s=String(str==null?"":str);
    const out=[];
    for(let i=0;i<s.length;i++){
      let code=s.charCodeAt(i);
      if(code<0x80){
        out.push(code);
      }else if(code<0x800){
        out.push(0xC0|(code>>6),0x80|(code&0x3F));
      }else if(code>=0xD800&&code<=0xDBFF&&i+1<s.length){
        const next=s.charCodeAt(++i);
        const cp=0x10000+(((code&0x3FF)<<10)|(next&0x3FF));
        out.push(0xF0|(cp>>18),0x80|((cp>>12)&0x3F),0x80|((cp>>6)&0x3F),0x80|(cp&0x3F));
      }else{
        out.push(0xE0|(code>>12),0x80|((code>>6)&0x3F),0x80|(code&0x3F));
      }
    }
    return new Uint8Array(out);
  };
  const B64_CHARS="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytesToBase64=bytes=>{
    let out="";
    const len=bytes.length;
    for(let i=0;i<len;i+=3){
      const b0=bytes[i];
      const b1=i+1<len?bytes[i+1]:0;
      const b2=i+2<len?bytes[i+2]:0;
      const n=(b0<<16)|(b1<<8)|b2;
      out+=B64_CHARS[(n>>18)&63];
      out+=B64_CHARS[(n>>12)&63];
      out+=i+1<len?B64_CHARS[(n>>6)&63]:"=";
      out+=i+2<len?B64_CHARS[n&63]:"=";
    }
    return out;
  };
  const writeU16=(arr,val)=>{arr.push(val&0xFF,(val>>>8)&0xFF);};
  const writeU32=(arr,val)=>{arr.push(val&0xFF,(val>>>8)&0xFF,(val>>>16)&0xFF,(val>>>24)&0xFF);};
  const buildZipStore=entries=>{
    const localParts=[];
    const centralParts=[];
    let offset=0;
    const dosTime=0;
    const dosDate=0x5D94; // 2026-12-20
    entries.forEach(entry=>{
      const nameBytes=utf8Bytes(entry.name);
      const dataBytes=typeof entry.data==="string"?utf8Bytes(entry.data):entry.data;
      const crc=crc32(dataBytes);
      const size=dataBytes.length;

      const lh=[];
      writeU32(lh,0x04034B50);
      writeU16(lh,20); // version needed
      writeU16(lh,0x0800); // UTF-8 flag
      writeU16(lh,0); // STORE
      writeU16(lh,dosTime);
      writeU16(lh,dosDate);
      writeU32(lh,crc);
      writeU32(lh,size);
      writeU32(lh,size);
      writeU16(lh,nameBytes.length);
      writeU16(lh,0); // extra length
      const lhBytes=new Uint8Array(lh);
      localParts.push(lhBytes,nameBytes,dataBytes);

      const ch=[];
      writeU32(ch,0x02014B50);
      writeU16(ch,20); // version made by
      writeU16(ch,20); // version needed
      writeU16(ch,0x0800); // UTF-8 flag
      writeU16(ch,0); // STORE
      writeU16(ch,dosTime);
      writeU16(ch,dosDate);
      writeU32(ch,crc);
      writeU32(ch,size);
      writeU32(ch,size);
      writeU16(ch,nameBytes.length);
      writeU16(ch,0); // extra
      writeU16(ch,0); // comment
      writeU16(ch,0); // disk start
      writeU16(ch,0); // internal attr
      writeU32(ch,0); // external attr
      writeU32(ch,offset);
      centralParts.push(new Uint8Array(ch),nameBytes);

      offset+=lhBytes.length+nameBytes.length+dataBytes.length;
    });

    const cdStart=offset;
    let cdSize=0;
    centralParts.forEach(p=>{cdSize+=p.length;});

    const eocd=[];
    writeU32(eocd,0x06054B50);
    writeU16(eocd,0);
    writeU16(eocd,0);
    writeU16(eocd,entries.length);
    writeU16(eocd,entries.length);
    writeU32(eocd,cdSize);
    writeU32(eocd,cdStart);
    writeU16(eocd,0);
    const eocdBytes=new Uint8Array(eocd);

    const totalLen=cdStart+cdSize+eocdBytes.length;
    const result=new Uint8Array(totalLen);
    let pos=0;
    localParts.forEach(p=>{result.set(p,pos);pos+=p.length;});
    centralParts.forEach(p=>{result.set(p,pos);pos+=p.length;});
    result.set(eocdBytes,pos);
    return result;
  };
  const colLetter=idx=>{
    let n=idx+1;
    let s="";
    while(n>0){
      const rem=(n-1)%26;
      s=String.fromCharCode(65+rem)+s;
      n=Math.floor((n-1)/26);
    }
    return s;
  };
  const buildSheetXml=sheet=>{
    const headers=Array.isArray(sheet.headers)?sheet.headers:[];
    const rows=Array.isArray(sheet.rows)?sheet.rows:[];
    const widths=Array.isArray(sheet.widths)?sheet.widths:[];
    const colsXml=widths.length
      ?"<cols>"+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+"</cols>"
      :"";
    const headerRowXml='<row r="1" ht="24" customHeight="1">'+headers.map((h,ci)=>
      '<c r="'+colLetter(ci)+'1" s="1" t="inlineStr"><is><t xml:space="preserve">'+xmlText(h)+"</t></is></c>"
    ).join("")+"</row>";
    const dataRowsXml=rows.map((r,ri)=>{
      const rowNum=ri+2;
      const cells=(Array.isArray(r)?r:[]).map((val,ci)=>{
        const ref=colLetter(ci)+rowNum;
        if(val===null||val===undefined||val==="") return "";
        if(typeof val==="number"){
          if(!Number.isFinite(val)) return "";
          return '<c r="'+ref+'" s="2" t="n"><v>'+String(val)+"</v></c>";
        }
        if(typeof val==="boolean"){
          return '<c r="'+ref+'" s="2" t="inlineStr"><is><t>'+(val?"Ya":"Tidak")+"</t></is></c>";
        }
        return '<c r="'+ref+'" s="2" t="inlineStr"><is><t xml:space="preserve">'+xmlText(safeExcelString(val))+"</t></is></c>";
      }).join("");
      return '<row r="'+rowNum+'">'+cells+"</row>";
    }).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
      colsXml+
      "<sheetData>"+headerRowXml+dataRowsXml+"</sheetData>"+
      "</worksheet>";
  };

  const buatXlsxBase64=data=>{
    if(!data||!data.excel) throw new Error("Data ekspor Excel tidak valid.");
    const sheets=[
      data.excel.ringkasan,
      data.excel.perKegiatan,
      data.excel.perIndikator
    ].filter(Boolean);
    if(sheets.length!==3) throw new Error("Data ekspor Excel harus memuat 3 lembar kerja.");

    const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
      '<Default Extension="xml" ContentType="application/xml"/>'+
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
      sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+
      "</Types>";

    const rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'+
      "</Relationships>";

    const workbook='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
      "<sheets>"+sheets.map((s,i)=>'<sheet name="'+xmlText(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+"</sheets>"+
      "</workbook>";

    const wbRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
      sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+
      '<Relationship Id="rId'+(sheets.length+1)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
      "</Relationships>";

    const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
      '<fonts count="2">'+
        '<font><sz val="10"/><color rgb="FF1F2937"/><name val="Calibri"/></font>'+
        '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'+
      "</fonts>"+
      '<fills count="3">'+
        '<fill><patternFill patternType="none"/></fill>'+
        '<fill><patternFill patternType="gray125"/></fill>'+
        '<fill><patternFill patternType="solid"><fgColor rgb="FF166534"/><bgColor indexed="64"/></patternFill></fill>'+
      "</fills>"+
      '<borders count="2">'+
        '<border><left/><right/><top/><bottom/><diagonal/></border>'+
        '<border>'+
          '<left style="thin"><color rgb="FFD1D5DB"/></left>'+
          '<right style="thin"><color rgb="FFD1D5DB"/></right>'+
          '<top style="thin"><color rgb="FFD1D5DB"/></top>'+
          '<bottom style="thin"><color rgb="FFD1D5DB"/></bottom>'+
          "<diagonal/>"+
        "</border>"+
      "</borders>"+
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
      '<cellXfs count="3">'+
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'+
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'+
      "</cellXfs>"+
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'+
      "</styleSheet>";

    const entries=[
      {name:"[Content_Types].xml",data:contentTypes},
      {name:"_rels/.rels",data:rootRels},
      {name:"xl/workbook.xml",data:workbook},
      {name:"xl/_rels/workbook.xml.rels",data:wbRels},
      {name:"xl/styles.xml",data:styles},
      {name:"xl/worksheets/sheet1.xml",data:buildSheetXml(sheets[0])},
      {name:"xl/worksheets/sheet2.xml",data:buildSheetXml(sheets[1])},
      {name:"xl/worksheets/sheet3.xml",data:buildSheetXml(sheets[2])}
    ];

    const zipBytes=buildZipStore(entries);
    return bytesToBase64(zipBytes);
  };

  return {
    BULAN_NAMA,
    UNIT_OPERASIONAL,
    MAX_FOTO_PER_KEGIATAN,
    isValidMonth,
    labelBulan,
    fmtTanggalId,
    fmtWibTimestamp,
    ringkasKegiatanOtomatis,
    susunDataEkspor,
    buatHtmlPdf,
    buatXlsxBase64,
    _zipStore:buildZipStore,
    _crc32:crc32
  };
});

// Tanya CEDC: menyusun kegiatan baru (alat siapkan_kegiatan) + penyaring privasi. (c) CEDC UNPRI.
// Modul murni bersama: server (sheets/bot.js, Apps Script) dan aplikasi (UI portal, untuk Tanya suara yang dipanggil
// langsung oleh Gemini Live). Keputusan Ilman 17 Des 2026: bot hanya MENGISI formulir Buat kegiatan; PIC sendiri yang
// menekan Terbitkan (acara kalender dan email undangan baru terkirim saat itu).
(function(root, build){
  const ind=typeof module!=="undefined"?require("./indikator.js"):root.CEDC_INDIKATOR;
  let kj=null,pust=null;
  if(typeof module!=="undefined"){
    try{kj=require("./kegiatan_jenis.js");}catch(e){kj=null;}
    try{pust=require("./pustaka_isian.js");}catch(e){pust=null;}
  }else{
    kj=root.CEDC_KEGIATAN_JENIS||null;
    pust=root.CEDC_PUSTAKA||null;
  }
  const api=build(ind,kj,pust);
  if(typeof module!=="undefined") module.exports=api; else root.CEDC_BOT_KEGIATAN=api;
})(globalThis,function(IND,KJ,PUST){
  "use strict";
  const UNIT_KODE_OBJ={CARU:1,IRU:1,IIU:1,LAU:1,TEU:1,QAU:1};
  const JENIS_KEGIATAN=Object.freeze(["acara","kunjungan","rapat","layanan","dokumen"]);
  const FAKULTAS_KODE=Object.freeze(KJ&&Array.isArray(KJ.FAKULTAS)&&KJ.FAKULTAS.length?KJ.FAKULTAS.map(f=>f.kode):["FKKG","FIKES","FKK","FH","FEB","FBK","FP","FPsi","FAST"]);
  const FAKULTAS_MAP={};FAKULTAS_KODE.forEach(k=>{FAKULTAS_MAP[k.toLowerCase()]=k;});
  const FIELD_ID_RE=/^[a-z0-9][a-z0-9_]{1,59}$/;
  const HARI=["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"];
  // Penyaring privasi: email, tautan, nomor HP/telepon, NIM (8 digit atau lebih) diganti tanda.
  const saring=t=>String(t==null?"":t)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,"[email]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi,"[tautan]")
    .replace(/(?:\+?62|\b0)[\s.-]?8[\d\s.-]{7,14}\d/g,"[nomor]")
    .replace(/\b\d{8,}\b/g,"[angka]")
    .replace(/[\r\n\t]+/g," ").replace(/\s{2,}/g," ").trim();
  // Penyaring privasi multi-baris (pertahankan ganti baris \n untuk daftar bernomor kendala/tindak lanjut).
  const saringMultibaris=t=>String(t==null?"":t)
    .replace(/\r\n?/g,"\n")
    .split("\n")
    .map(line=>saring(line))
    .filter((line,idx,arr)=>line!==""||(idx>0&&idx<arr.length-1))
    .join("\n")
    .replace(/\n{3,}/g,"\n\n")
    .trim();

  // Alat (function calling; skema OpenAPI "parameters" agar diterima generateContent dan Live API). Keduanya hanya MENGISI
  // formulir di aplikasi; PIC memeriksa lalu menekan Terbitkan/Simpan sendiri.
  const S=(d,x)=>Object.assign({type:"STRING",description:d},x||{});
  const ALAT_KEGIATAN={name:"siapkan_kegiatan",
    description:"Mengisi formulir Buat kegiatan di aplikasi dengan rincian yang sudah disepakati dengan PIC. Tidak menerbitkan; PIC menekan Terbitkan sendiri.",
    parameters:{type:"OBJECT",properties:{
      title:S("Judul kegiatan, singkat"),
      day:S("Tanggal YYYY-MM-DD"),
      start:S("Jam mulai HH:MM (WIB, 24 jam)"),
      end:S("Jam selesai HH:MM (WIB). Bila tidak disebut, 1 jam setelah mulai"),
      location:S("Tempat, atau 'Daring'"),
      guests:{type:"ARRAY",items:S("Kode unit",{enum:Object.keys(UNIT_KODE_OBJ)}),description:"Kode unit tamu yang diundang (bukan unit penyelenggara)"},
      wantMeet:{type:"BOOLEAN",description:"Buat tautan Google Meet"},
      program:S("Kode atau nama program bila kegiatan masuk laporan program; kosong bila agenda saja"),
      notes:S("Catatan singkat (opsional)")},
      required:["title","day","start"]}};
  const METODE=["COUNT","SUM","MANUAL","STAGE"];
  const ALAT_PROGRAM={name:"siapkan_program",
    description:"Mengisi formulir Program baru di aplikasi (nama, tujuan, jadwal, indikator). Tidak menyimpan; PIC menekan Simpan sendiri.",
    parameters:{type:"OBJECT",properties:{
      name:S("Nama program"),
      goal:S("Tujuan atau luaran program (opsional)"),
      jadwal:S("Kapan program wajib dilaporkan: activity = sesuai kegiatan (bawaan), monthly = setiap bulan, months = bulan tertentu",{enum:["activity","monthly","months"]}),
      bulan:{type:"ARRAY",items:{type:"INTEGER"},description:"Nomor bulan 1-12 bila jadwal = months"},
      activityType:S("Jenis kegiatan bawaan program: acara = acara dengan peserta, kunjungan = kunjungan atau audiensi, rapat = rapat atau koordinasi, layanan = layanan rutin, dokumen = pekerjaan dokumen atau sistem",{enum:JENIS_KEGIATAN}),
      indicators:{type:"ARRAY",description:"Indikator (disarankan 1 sampai 3; urutan ke-1 adalah indikator utama)",items:{type:"OBJECT",properties:{
        name:S("Nama indikator"),measure:S("Satuan, mis. orang, sesi, perusahaan"),
        method:S("Cara terisi: COUNT = "+IND.labelMetode("COUNT")+"; SUM = "+IND.labelMetode("SUM")+"; MANUAL = "+IND.labelMetode("MANUAL")+"; STAGE = "+IND.labelMetode("STAGE"),{enum:METODE}),
        definition:S("Arti indikator dalam 1 kalimat sederhana")},required:["name","method"]}}},
      required:["name"]}};
  // 18 Des 2026 (permintaan Ilman): bot juga menyiapkan perubahan kegiatan yang sudah ada, pembatalan, lapor hasil kegiatan,
  // dan isi laporan program bulanan. Semua hanya MEMBUKA formulir yang sudah ada di aplikasi dalam keadaan terisi; PIC menekan
  // Simpan / Ya, batalkan sendiri. Kegiatan dirujuk dengan kode "ref" dari DATA (8 karakter awal ID kegiatan).
  const REF=S("Kode ref kegiatan dari DATA (kolom ref, 8 karakter)");
  const ALAT_UBAH={name:"ubah_kegiatan",
    description:"Membuka formulir ubah kegiatan yang SUDAH ADA dengan perubahan yang disepakati (judul, tanggal, jam, tempat, unit tamu, catatan). Isi hanya yang berubah. Tidak menyimpan; PIC menekan Simpan perubahan sendiri.",
    parameters:{type:"OBJECT",properties:{ref:REF,title:S("Judul baru"),day:S("Tanggal baru YYYY-MM-DD"),start:S("Jam mulai baru HH:MM"),end:S("Jam selesai baru HH:MM"),
      location:S("Tempat baru"),guests:{type:"ARRAY",items:S("Kode unit",{enum:Object.keys(UNIT_KODE_OBJ)}),description:"Daftar LENGKAP unit tamu setelah diubah"},notes:S("Catatan baru")},required:["ref"]}};
  const ALAT_BATAL={name:"batalkan_kegiatan",
    description:"Membuka konfirmasi pembatalan kegiatan yang sudah terbit. Tidak membatalkan; PIC menekan Ya, batalkan sendiri.",
    parameters:{type:"OBJECT",properties:{ref:REF},required:["ref"]}};
  const ALAT_LAPOR={name:"lapor_kegiatan",
    description:"Mengisi formulir Lapor kegiatan secara lengkap (status pelaksanaan, tanggal pelaksanaan, angka hasil indikator SUM, fakultas sasaran, daftar peserta eksternal bila didikte/disetujui PIC, isian tambahan resmi dari pustaka, kendala, serta tindak lanjut). Hanya untuk kegiatan yang Dilaporkan ke program. Jangan sertakan nomor HP atau email. Tidak menyimpan; PIC menekan Simpan hasil sendiri.",
    parameters:{type:"OBJECT",properties:{ref:REF,status:S("done = terlaksana, cancelled = batal, scheduled = belum",{enum:["done","cancelled","scheduled"]}),
      actual:S("Tanggal pelaksanaan YYYY-MM-DD (bila terlaksana)"),
      hasil:{type:"ARRAY",description:"Angka hasil per indikator SUM program",items:{type:"OBJECT",properties:{indikator:S("ID atau nama indikator"),nilai:{type:"NUMBER",description:"Angka hasil"}},required:["indikator","nilai"]}},
      fakultas:{type:"ARRAY",items:S("Kode fakultas resmi UNPRI",{enum:FAKULTAS_KODE}),description:"Kode fakultas sasaran resmi UNPRI (hanya dari 9 kode: "+FAKULTAS_KODE.join(", ")+")"},
      extras:{type:"ARRAY",description:"Isian tambahan resmi dari PUSTAKA ISIAN AKTIF",items:{type:"OBJECT",properties:{field_id:S("ID isian resmi dari PUSTAKA ISIAN AKTIF"),nilai:S("Nilai isian (angka atau teks sesuai tipe)")},required:["field_id","nilai"]}},
      adaEksternal:{type:"BOOLEAN",description:"Tandai true bila kegiatan melibatkan peserta eksternal"},
      peserta:{type:"ARRAY",description:"Daftar peserta eksternal atau mitra yang disebutkan PIC (nama lengkap, instansi/perusahaan, dan jabatan opsional; isian parsial seperti nama saja atau instansi saja diperbolehkan agar PIC tinggal melengkapi di formulir; tanpa nomor HP atau email)",items:{type:"OBJECT",properties:{nama:S("Nama lengkap peserta (opsional bila hanya menyebut instansi)"),instansi:S("Instansi, lembaga, atau perusahaan peserta (opsional bila hanya menyebut nama)"),jabatan:S("Jabatan atau peran peserta (opsional)")}}},
      kendala:S("Catatan kendala pelaksanaan kegiatan (opsional, maksimal 1000 huruf)"),
      tindakLanjut:S("Catatan rencana tindak lanjut kegiatan (opsional, maksimal 1000 huruf)")},required:["ref"]}};
  const ALAT_LAPORAN={name:"isi_laporan_program",
    description:"Membuka formulir laporan program bulanan dalam keadaan terisi (target, realisasi untuk indikator yang diisi sendiri tiap bulan, tahap untuk tahapan pekerjaan, catatan). Indikator yang dihitung otomatis dari jumlah kegiatan atau dijumlah dari laporan kegiatan terisi otomatis, jangan diisi. Tidak menyimpan; PIC menekan Simpan laporan sendiri.",
    parameters:{type:"OBJECT",properties:{program:S("Kode program"),bulan:S("Bulan laporan YYYY-MM"),
      nilai:{type:"ARRAY",description:"Isian per indikator",items:{type:"OBJECT",properties:{indikator:S("ID atau nama indikator"),target:{type:"NUMBER",description:"Target bulan ini"},
        realisasi:{type:"NUMBER",description:"Realisasi (hanya indikator: "+IND.labelMetode("MANUAL")+")"},tahap:S("Tahap aktual (hanya indikator: "+IND.labelMetode("STAGE")+")")},required:["indikator"]}},
      catatan:S("Catatan bulan ini (opsional)")},required:["program"]}};
  const ALAT=[ALAT_KEGIATAN,ALAT_PROGRAM,ALAT_UBAH,ALAT_BATAL,ALAT_LAPOR,ALAT_LAPORAN];
  // Longgar: "9", "9.30", "09:30:00", "pukul 13.00", "13:00 WIB" diterima (model suara kadang tidak persis HH:MM).
  const jam=t=>{const m=/(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?/.exec(String(t||"").trim());if(!m)return "";const h=+m[1],n=+(m[2]||0);return h<24&&n<60?String(h).padStart(2,"0")+":"+String(n).padStart(2,"0"):"";};
  // Tanggal: YYYY-MM-DD di mana saja dalam teks, atau D/M/YYYY (D-M-YYYY). Tanggal yang tidak ada (31 Feb) ditolak.
  const tanggal=t=>{const x=String(t||"");let y,mo,d,m=/(\d{4})-(\d{1,2})-(\d{1,2})/.exec(x);if(m){y=+m[1];mo=+m[2];d=+m[3];}else if((m=/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(x))){d=+m[1];mo=+m[2];y=+m[3];}else return "";
    const iso=y+"-"+String(mo).padStart(2,"0")+"-"+String(d).padStart(2,"0"),c=new Date(iso+"T00:00:00Z");return !isNaN(c)&&c.toISOString().slice(0,10)===iso?iso:"";};
  const tambahJam=(t,menit)=>{const [h,m]=t.split(":").map(Number),x=Math.min(h*60+m+menit,23*60+45);return String(Math.floor(x/60)).padStart(2,"0")+":"+String(x%60).padStart(2,"0");};
  // Periksa argumen dari model: format saja (program dan hak unit diperiksa aplikasi). null bila tidak layak dipakai.
  const drafKegiatan=a=>{
    if(!a||typeof a!=="object")return null;
    const title=saring(a.title).slice(0,100),day=tanggal(a.day),start=jam(a.start);
    if(!title||!day||!start)return null;
    let end=jam(a.end);if(!end||end<=start)end=tambahJam(start,60);
    const guests=[...new Set((Array.isArray(a.guests)?a.guests:[]).map(x=>String(x).toUpperCase().trim()).filter(x=>UNIT_KODE_OBJ[x]))];
    return {title,day,start,end,location:saring(a.location).slice(0,150),guests,wantMeet:a.wantMeet===true,program:saring(a.program).slice(0,110),notes:saring(a.notes).slice(0,1000)};
  };
  const drafProgram=a=>{
    if(!a||typeof a!=="object")return null;
    const name=saring(a.name).slice(0,110);if(!name)return null;
    let jadwal=["activity","monthly","months"].includes(a.jadwal)?a.jadwal:"activity";
    const bulan=[...new Set((Array.isArray(a.bulan)?a.bulan:[]).map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=12))].sort((x,y)=>x-y);
    if(jadwal==="months"&&!bulan.length)jadwal="activity";
    const inds=(Array.isArray(a.indicators)?a.indicators:[]).map(x=>x&&typeof x==="object"?{name:saring(x.name).slice(0,90),measure:saring(x.measure).slice(0,40),
      method:METODE.includes(String(x.method||"").toUpperCase())?String(x.method).toUpperCase():"MANUAL",definition:saring(x.definition).slice(0,350)}:null).filter(x=>x&&x.name).slice(0,8);
    const atRaw=String(a.activityType||a.activity_type||"").trim().toLowerCase();
    const activityType=JENIS_KEGIATAN.includes(atRaw)?atRaw:"";
    return {name,goal:saring(a.goal).slice(0,500),jadwal:{mode:jadwal,bulan:jadwal==="months"?bulan:[]},activityType,inds};
  };
  const ref=x=>{const m=/[0-9a-z][0-9a-z-]{3,}/i.exec(String(x||""));return m?m[0].toLowerCase().slice(0,12):"";};
  const angka=x=>{if(x===null||x===undefined||x==="")return null;const n=Number(String(x).replace(",","."));return isFinite(n)&&n>=0?n:null;};
  const bulanIso=x=>{const m=/(\d{4})-(\d{1,2})/.exec(String(x||""));return m&&+m[2]>=1&&+m[2]<=12?m[1]+"-"+String(+m[2]).padStart(2,"0"):"";};
  const drafUbah=a=>{
    if(!a||typeof a!=="object"||!ref(a.ref))return null;
    const d={ref:ref(a.ref)};
    if(saring(a.title))d.title=saring(a.title).slice(0,100);
    if(tanggal(a.day))d.day=tanggal(a.day);
    if(jam(a.start))d.start=jam(a.start);
    if(jam(a.end))d.end=jam(a.end);
    if(a.location!=null&&saring(a.location))d.location=saring(a.location).slice(0,150);
    if(Array.isArray(a.guests))d.guests=[...new Set(a.guests.map(x=>String(x).toUpperCase().trim()).filter(x=>UNIT_KODE_OBJ[x]))];
    if(a.notes!=null&&saring(a.notes))d.notes=saring(a.notes).slice(0,1000);
    return Object.keys(d).length>1?d:null;
  };
  const drafBatal=a=>a&&ref(a.ref)?{ref:ref(a.ref)}:null;
  const normFakultas=raw=>{
    const list=Array.isArray(raw)?raw:(typeof raw==="string"?raw.split(/[,;]+/):[]);
    if(!list.length)return [];
    const out=[],seen={};
    list.forEach(x=>{
      const t=String(x==null?"":x).trim();
      if(!t)return;
      let k=(KJ&&typeof KJ.kodeFakultas==="function")?KJ.kodeFakultas(t):(FAKULTAS_MAP[t.toLowerCase()]||"");
      if(!k&&FAKULTAS_MAP[t.toLowerCase()])k=FAKULTAS_MAP[t.toLowerCase()];
      if(k&&!seen[k]){seen[k]=1;out.push(k);}
    });
    return out;
  };
  const petaPustaka=src=>{
    const m=new Map();
    if(!src)return m;
    const put=(k,v)=>{
      if(!v||typeof v!=="object")return;
      const fid=String(v.field_id||k||"").trim();
      if(!fid)return;
      const item=(PUST&&typeof PUST.normalisasiItem==="function")?PUST.normalisasiItem({...v,field_id:fid}):Object.assign({},v,{field_id:fid});
      if(v.active===false)item.active=false;
      if(v.is_private===true||v.is_private==="TRUE")item.is_private=true;
      m.set(fid,item);
    };
    if(src instanceof Map)src.forEach((v,k)=>put(k,v));
    else if(Array.isArray(src))src.forEach(v=>put(v&&v.field_id,v));
    else if(typeof src==="object")Object.keys(src).forEach(k=>put(k,src[k]));
    return m;
  };
  const drafLapor=(a,opts)=>{
    if(!a||typeof a!=="object"||!ref(a.ref))return null;
    const statusEksplisit=a.status!=null&&String(a.status).trim()!=="";
    const status=["done","cancelled","scheduled"].includes(a.status)?a.status:"done";
    const hasil=(Array.isArray(a.hasil)?a.hasil:[]).map(x=>{
      if(!x||typeof x!=="object")return null;
      const ind=saring(x.indikator||x.id||x.nama||"").slice(0,90);
      const val=angka(x.nilai!==undefined?x.nilai:x.value);
      return ind&&val!==null?{indikator:ind,nilai:val}:null;
    }).filter(Boolean).slice(0,12);
    const fakultas=normFakultas(a.fakultas);
    const pesSources=[a.peserta,a.mitra,a.pesertaEksternal,a.peserta_eksternal,a.daftarPeserta,a.daftar_peserta];
    let rawPes=[];
    for(const src of pesSources){
      if(Array.isArray(src)&&src.length){rawPes=src;break;}
      if(src&&typeof src==="object"&&!Array.isArray(src)){rawPes=[src];break;}
    }
    const peserta=rawPes.slice(0,30).map(x=>{
      if(!x||typeof x!=="object")return null;
      const nama=saring(x.nama??x.name??x.full_name??x.fullName??x.namaLengkap??x.nama_lengkap??"").replace(/[\u2013\u2014]/g,"-").slice(0,120);
      const instansi=saring(x.instansi??x.org??x.perusahaan??x.mitra??x.institusi??x.institution??x.organization??x.company??x.lembaga??"").replace(/[\u2013\u2014]/g,"-").slice(0,150);
      const jabatan=saring(x.jabatan??x.role??x.posisi??x.position??x.role_title??x.roleTitle??"").replace(/[\u2013\u2014]/g,"-").slice(0,100);
      if(!nama&&!instansi)return null;
      return {nama,instansi,jabatan};
    }).filter(Boolean);
    const adaEksternal=a.adaEksternal===true||a.ada_eksternal===true||peserta.length>0;
    const kendala=a.kendala!=null?saringMultibaris(a.kendala).replace(/[\u2013\u2014]/g,"-").slice(0,1000):"";
    const tlRaw=a.tindakLanjut!==undefined?a.tindakLanjut:a.tindak_lanjut;
    const tindakLanjut=tlRaw!=null?saringMultibaris(tlRaw).replace(/[\u2013\u2014]/g,"-").slice(0,1000):"";
    const hasPustaka=Boolean(opts&&opts.pustaka!=null);
    const pMap=hasPustaka?petaPustaka(opts.pustaka):null;
    const extrasById=new Map();
    const extrasDitolak=[];
    const tolak=fid=>{const s=saring(fid).slice(0,60);if(s&&!extrasDitolak.includes(s))extrasDitolak.push(s);};
    const rawExtras=Array.isArray(a.extras)?a.extras:(a.extras&&typeof a.extras==="object"?Object.entries(a.extras).map(([field_id,nilai])=>({field_id,nilai})):[]);
    rawExtras.slice(0,20).forEach(x=>{
      if(!x||typeof x!=="object")return;
      const fid=String(x.field_id||x.id||"").trim();
      const rawNilai=x.nilai!==undefined?x.nilai:x.value;
      if(!fid)return;
      if(rawNilai===null||rawNilai===undefined||String(rawNilai).trim()==="")return;
      if(hasPustaka){
        const def=pMap.get(fid);
        if(!def||def.status==="archived"||def.active===false||def.is_private===true||def.is_private==="TRUE"){tolak(fid);return;}
        const ft=String(def.field_type||"text").toLowerCase();
        if(ft==="number"){
          const n=angka(rawNilai);
          if(n===null){tolak(fid);return;}
          extrasById.set(fid,{field_id:fid,nilai:n});
        }else if(ft==="select"){
          const opsiList=Array.isArray(def.options)&&def.options.length?def.options:(PUST&&typeof PUST.normalisasiOpsi==="function"?PUST.normalisasiOpsi(def.unit_or_options):String(def.unit_or_options||"").split("|").map(s=>s.trim()).filter(Boolean));
          const isMulti=PUST&&typeof PUST.adalahMultiSelect==="function"?PUST.adalahMultiSelect(def):(fid!=="moda_pelaksanaan");
          if(opsiList.length){
            if(isMulti){
              const arr=PUST&&typeof PUST.uraiNilaiSelect==="function"?PUST.uraiNilaiSelect(rawNilai,def):[];
              const excl=PUST&&typeof PUST.opsiEksklusif==="function"?PUST.opsiEksklusif(fid):[];
              const nonExcl=arr.filter(m=>!excl.includes(m));
              const finalArr=nonExcl.length?nonExcl:arr.slice(0,1);
              if(!finalArr.length){tolak(fid);return;}
              extrasById.set(fid,{field_id:fid,nilai:saring(finalArr.join(", ")).slice(0,400)});
            }else{
              const rawVal=saring(String(rawNilai)).slice(0,200);
              const match=opsiList.find(o=>o===rawVal)||opsiList.find(o=>o.toLowerCase()===rawVal.toLowerCase());
              if(!match){tolak(fid);return;}
              extrasById.set(fid,{field_id:fid,nilai:saring(match).slice(0,200)});
            }
          }else{
            const rawVal=saring(String(rawNilai)).slice(0,200);
            if(rawVal)extrasById.set(fid,{field_id:fid,nilai:rawVal});
          }
        }else{
          const t=saring(String(rawNilai)).slice(0,300);
          if(t)extrasById.set(fid,{field_id:fid,nilai:t});
        }
      }else{
        if(!FIELD_ID_RE.test(fid)){tolak(fid);return;}
        const t=saring(String(rawNilai)).slice(0,300);
        if(t)extrasById.set(fid,{field_id:fid,nilai:t});
      }
    });
    const out={ref:ref(a.ref),status,actual:status==="done"?tanggal(a.actual):"",hasil,fakultas,extras:[...extrasById.values()],extrasDitolak,adaEksternal};
    if(statusEksplisit)out.statusEksplisit=true;
    else Object.defineProperty(out,"statusEksplisit",{value:false,enumerable:false,configurable:true,writable:true});
    if(peserta.length)out.peserta=peserta;
    if(kendala)out.kendala=kendala;
    if(tindakLanjut)out.tindakLanjut=tindakLanjut;
    return out;
  };
  const drafLaporan=a=>{
    if(!a||typeof a!=="object")return null;
    const program=saring(a.program).slice(0,110);if(!program)return null;
    const nilai=(Array.isArray(a.nilai)?a.nilai:[]).map(x=>x&&typeof x==="object"?{indikator:saring(x.indikator).slice(0,90),target:angka(x.target),realisasi:angka(x.realisasi),tahap:saring(x.tahap).slice(0,180)}:null)
      .filter(x=>x&&x.indikator&&(x.target!==null||x.realisasi!==null||x.tahap)).slice(0,12);
    return {program,bulan:bulanIso(a.bulan),nilai,catatan:saring(a.catatan).slice(0,1000)};
  };
  // Apa yang kurang dari panggilan alat yang ditolak (dikirim balik ke model agar bertanya lagi, dan ditampilkan ke PIC).
  const kurang=f=>{const a=(f&&f.args)||{},n=f&&f.name;if(n==="siapkan_program")return saring(a.name)?"":"nama program";
    if(n==="ubah_kegiatan")return !ref(a.ref)?"kode ref kegiatan":drafUbah(a)?"":"apa yang diubah";
    if(n==="batalkan_kegiatan"||n==="lapor_kegiatan")return ref(a.ref)?"":"kode ref kegiatan";
    if(n==="isi_laporan_program")return saring(a.program)?"":"kode program";
    return [!saring(a.title)&&"judul",!tanggal(a.day)&&"tanggal (YYYY-MM-DD)",!jam(a.start)&&"jam mulai"].filter(Boolean).join(", ");};
  const BACA={siapkan_kegiatan:["kegiatan",drafKegiatan],siapkan_program:["program",drafProgram],ubah_kegiatan:["ubah",drafUbah],
    batalkan_kegiatan:["batal",drafBatal],lapor_kegiatan:["lapor",drafLapor],isi_laporan_program:["laporan",drafLaporan]};
  const JENIS=["kegiatan","program","ubah","batal","lapor","laporan"];
  const TOMBOL={kegiatan:"Buka formulir kegiatan",program:"Buka formulir program",ubah:"Buka formulir ubah kegiatan",batal:"Buka konfirmasi batal",lapor:"Buka formulir lapor kegiatan",laporan:"Buka laporan program"};
  // Satu panggilan alat (dari generateContent atau Live API) -> {jenis, draf} atau null.
  const bacaPanggilan=(f,opts)=>{
    const b=f&&BACA[f.name];
    if(!b)return null;
    const src=f.args&&typeof f.args==="object"?f.args:{};
    let args=src;
    const ctxRef=ref(opts?.konteks?.kegiatanRef);
    const ctxProg=saring(opts?.konteks?.programId);
    if((f.name==="lapor_kegiatan"||f.name==="ubah_kegiatan"||f.name==="batalkan_kegiatan")&&!ref(src.ref)&&ctxRef){
      args={...src,ref:ctxRef};
    }else if(f.name==="isi_laporan_program"&&!saring(src.program)&&ctxProg){
      args={...src,program:ctxProg};
    }
    const d=b[1](args,opts);
    return d?{jenis:b[0],draf:d}:null;
  };
  // Ambil panggilan alat pertama yang layak dari jawaban generateContent (bila ada).
  const bacaAlat=(j,opts)=>{
    const c=j&&j.candidates&&j.candidates[0],p=c&&c.content&&c.content.parts;
    for(const x of p||[]){const r=x&&x.functionCall&&bacaPanggilan(x.functionCall,opts);if(r)return r;}
    return null;
  };
  const petaLabelProgram=opts=>{
    const indMap=new Map(),progMap=new Map();
    const progs=Array.isArray(opts&&opts.programs)?opts.programs:[];
    progs.forEach(p=>{
      if(!p||typeof p!=="object")return;
      const pid=String(p.id||p.program_id||"").trim();
      const pname=saring(p.name||"");
      if(pid&&pname)progMap.set(pid.toLowerCase(),pname);
      (Array.isArray(p.indicators)?p.indicators:[]).forEach(i=>{
        if(!i||typeof i!=="object")return;
        const iid=String(i.id||i.indicator_id||"").trim();
        const iname=saring(i.name||"");
        if(iid&&iname)indMap.set(iid.toLowerCase(),iname);
      });
    });
    return {indMap,progMap};
  };
  const labelIndikator=(raw,indMap)=>{
    const s=saring(raw||"");
    if(!s)return "indikator";
    const hit=indMap.get(s.toLowerCase());
    if(hit)return hit;
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(s))return "indikator hasil";
    return s;
  };
  const labelProgram=(raw,progMap)=>{
    const s=saring(raw||"");
    if(!s)return "program";
    const hit=progMap.get(s.toLowerCase());
    if(hit)return hit;
    if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))return "program terpilih";
    return s;
  };
  const pesanDraf=(r,opts)=>{
    const d=r.draf;
    const {indMap,progMap}=petaLabelProgram(opts);
    if(r.jenis==="ubah")return "Formulir **ubah kegiatan** sudah saya buka dengan perubahan: "+["title","day","start","end","location","guests","notes"].filter(k=>d[k]!==undefined).map(k=>({title:"judul",day:"tanggal",start:"jam mulai",end:"jam selesai",location:"tempat",guests:"unit tamu",notes:"catatan"})[k]).join(", ")+". Periksa dulu, lalu tekan **Simpan perubahan**. Bila jadwal atau tamu berubah, PIC unit diundang menerima pembaruan.";
    if(r.jenis==="batal")return "Konfirmasi **pembatalan** sudah saya buka. Bila benar, tekan **Ya, batalkan**. Acara di Master Agenda ikut dibatalkan.";
    if(r.jenis==="lapor"){
      const fakList=Array.isArray(d.fakultas)?d.fakultas:[];
      const extList=Array.isArray(d.extras)?d.extras:[];
      const pesList=Array.isArray(d.peserta)?d.peserta:[];
      const ditolak=Array.isArray(d.extrasDitolak)?d.extrasDitolak:[];
      const bagian=[];
      bagian.push("status "+({done:"terlaksana",cancelled:"batal",scheduled:"belum terlaksana"})[d.status]+(d.actual?" pada "+d.actual:""));
      if(Array.isArray(d.hasil)&&d.hasil.length)bagian.push("hasil "+d.hasil.map(x=>labelIndikator(x.indikator,indMap)+" "+x.nilai).join("; "));
      if(fakList.length)bagian.push("fakultas "+fakList.join(", "));
      if(pesList.length)bagian.push(pesList.length+" peserta eksternal");
      if(extList.length)bagian.push(extList.length+" isian tambahan");
      if(d.kendala)bagian.push("kendala");
      if(d.tindakLanjut)bagian.push("tindak lanjut");
      let pesan="Formulir **Lapor kegiatan** sudah saya isi: "+bagian.join(", ")+".";
      if(ditolak.length)pesan+=" Catatan: isian "+ditolak.join(", ")+" dilewati karena tidak terdaftar aktif atau bersifat privat.";
      if(d.adaEksternal&&!pesList.length)pesan+=" Daftar peserta eksternal perlu diisi manual langsung di formulir.";
      return pesan+" Periksa dulu, lalu tekan **Simpan hasil**.";
    }
    if(r.jenis==="laporan")return "Formulir **laporan program** "+labelProgram(d.program,progMap)+(d.bulan?" bulan "+d.bulan:"")+" sudah saya buka"+(d.nilai.length?" dan isi "+d.nilai.length+" indikator":"")+". Periksa dulu, lalu tekan **Simpan laporan**.";
    if(r.jenis==="program"){
      const labelJenis=d.activityType&&KJ&&typeof KJ.infoJenis==="function"?KJ.infoJenis(d.activityType).label:d.activityType;
      return "Formulir **Program baru** sudah saya isi: "+d.name+(labelJenis?", jenis "+labelJenis:"")+(d.inds.length?", dengan "+d.inds.length+" indikator ("+d.inds.map(x=>x.name+": "+IND.labelMetode(x.method)).join("; ")+")":", belum ada indikator")+". Periksa dulu, lalu tekan **Simpan**.";
    }
    return "Formulir **Buat kegiatan** sudah saya isi: "+d.title+", "+HARI[new Date(d.day+"T00:00:00Z").getUTCDay()]+" "+d.day+" pukul "+d.start+"-"+d.end+
      (d.guests.length?", mengundang "+d.guests.join(", "):"")+(d.program?", program "+d.program:", agenda saja")+". Periksa dulu, lalu tekan **Terbitkan**.";
  };

  return {saring,tanggal,jam,ref,kurang,FAKULTAS_KODE,JENIS_KEGIATAN,ALAT,ALAT_KEGIATAN,ALAT_PROGRAM,ALAT_LAPOR,JENIS,TOMBOL,drafKegiatan,drafProgram,drafUbah,drafBatal,drafLapor,drafLaporan,bacaPanggilan,bacaAlat,pesanDraf};
});

(()=>{
// ===== 00_dasar.js
// Portal Program Kerja CEDC UNPRI. UI redesain 7 Des 2026 (varian C "Putih editorial").
// v14: huruf Google Sans Flex dimuat tanpa menahan tampilan pertama (sebelumnya stylesheet di <head> memblokir render).
const FONT_URL="https://fonts.googleapis.com/css2?family=Google+Sans+Flex:opsz,wght@6..144,300..800&display=swap";
{const l=document.createElement("link");l.rel="stylesheet";l.href=FONT_URL;document.head.append(l);}
// (c) CEDC UNPRI. Semua bagian js/ digabung build menjadi satu IIFE di Index.html.
// Bagian dasar: elemen, escape, penyimpanan lokal, ikon, tombol.
"use strict";
const m=CEDC,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const live=typeof google!=="undefined"&&!!google.script?.run;
const main=$("#main"),panel=$("#panel"),dlg=$("#dlg"),unitSel=$("#unit");
const KEY="cedc-portal-sheets-v1",FKEY="cedc-portal-filter",VKEY="cedc-portal-view";
const UNITS=m.units;
const UNAME={CARU:"Career and Alumni Relations",IRU:"Industry Relations",IIU:"Industry Immersion",LAU:"Linkage and Alignment",TEU:"Training and Entrepreneurship",QAU:"Quality Assurance",CEDC:"Kepala CEDC"};
// 17 Des: unit CEDC (Kepala CEDC) untuk rapat pusat; tidak ditawarkan sebagai unit tamu (tidak punya PIC sendiri).
const tamuDari=u=>UNITS.filter(x=>x!==u&&x!=="CEDC");
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const cv=u=>"var(--"+(UNITS.includes(u)?u:"QAU")+")";
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v);}catch{return d;}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch{}}};
const fmt=x=>x===null||x===undefined?"":new Intl.NumberFormat("id-ID",{maximumFractionDigits:2}).format(x);
const uuid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const sv=(d,c="i")=>'<svg class="'+c+'" viewBox="0 0 24 24">'+d+'</svg>';
const I={
 x:sv('<path d="M6 6l12 12M18 6L6 18"/>'),
 l:sv('<path d="M14 6l-6 6 6 6"/>',"i s"),
 r:sv('<path d="M10 6l6 6-6 6"/>',"i s"),
 clock:sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
 pin:sv('<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'),
 cam:sv('<rect x="3.5" y="6.5" width="12" height="11" rx="2.5"/><path d="M15.5 10.5l5-3v9l-5-3"/>'),
 ppl:sv('<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.5"/><path d="M15.5 14.2a4.5 4.5 0 0 1 5 4.8"/>'),
 org:sv('<path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-5h6v5M4 20h16"/>'),
 doc:sv('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>'),
 note:sv('<path d="M5 5h14v10l-4 4H5z"/><path d="M8 9h8M8 13h5"/>'),
 sync:sv('<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',"i s"),
 ok:sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>',"i s"),
 plus:sv('<path d="M12 5v14M5 12h14"/>',"i s")
};
const btn=(label,attrs="",cls="out")=>'<button type="button" class="btn '+cls+'" '+attrs+'>'+label+'</button>';
const empty=(t,s)=>'<div class="empty"><svg viewBox="0 0 80 72" aria-hidden="true"><use href="#done"/></svg><span><b>'+esc(t)+'</b><span>'+esc(s)+'</span></span></div>';
const skel=n=>'<div class="skel" aria-label="Memuat">'+"<i></i>".repeat(n)+'</div>';

// ===== 01_tanggal.js
// Utilitas tanggal WIB (fungsi murni). Portal Program Kerja CEDC UNPRI.
const TZ="Asia/Jakarta";
const ymd=d=>new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
const today=()=>ymd(new Date());
const nowMin=()=>{const [h,mi]=new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date()).split(":").map(Number);return h*60+mi;};
const D=s=>{const [y,mo,d]=s.split("-").map(Number);return new Date(Date.UTC(y,mo-1,d));};
const S=d=>d.toISOString().slice(0,10);
const add=(s,n)=>{const d=D(s);d.setUTCDate(d.getUTCDate()+n);return S(d);};
const addMonth=(ym,n)=>S(new Date(Date.UTC(+ym.slice(0,4),+ym.slice(5,7)-1+n,1))).slice(0,7);
const dow=s=>D(s).getUTCDay();
const monStart=s=>add(s,-((dow(s)+6)%7));
const HARI=["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"],H3=["Min","Sen","Sel","Rab","Kam","Jum","Sab"];
const BULAN=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"];
const B3=BULAN.map(b=>b.slice(0,3));
const dnum=s=>+s.slice(8,10),mnum=s=>+s.slice(5,7)-1;
const fDay=s=>s?HARI[dow(s)]+", "+dnum(s)+" "+BULAN[mnum(s)]+" "+s.slice(0,4):"-";
const fShort=s=>s?H3[dow(s)]+", "+dnum(s)+" "+B3[mnum(s)]:"-";
const fMonth=ym=>BULAN[+ym.slice(5,7)-1]+" "+ym.slice(0,4);
const hm=s=>String(s||"").replace(":",".");
const mins=s=>{const [a,b]=String(s||"0:0").split(":").map(Number);return a*60+(b||0);};
const tstr=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");

// ===== 02_data.js
// Data portal: muat dari server (Apps Script) atau lokal, simpan per catatan dengan revisi.
let db;
if(!live){const demo=typeof window.CEDC_DEMO==="function"?window.CEDC_DEMO():null;db=demo||ls.get(KEY,null);if(db?.v!==1)db=null;}
db ||= live?{v:1,programs:[],activities:[],reports:[],pustaka:[],usulan:[]}:m.initial();
db.pustaka||=[];db.usulan||=[];
if(!live&&!db.pustaka.length&&globalThis.CEDC_PUSTAKA?.PUSTAKA_AWAL){
  db.pustaka=globalThis.CEDC_PUSTAKA.PUSTAKA_AWAL.map(x=>globalThis.CEDC_PUSTAKA.normalisasiItem?globalThis.CEDC_PUSTAKA.normalisasiItem({...x,status:"active",created_by:"sistem@cedc",updated_at:""}):{...x,status:"active"});
}
let unit="CARU",sess=null,recordsLoaded=!live,cloudReady=!live,denied="",basi=false;// basi = data dari penyimpanan HP, belum diperbarui server (simpan ditahan)
let cloudMsg=live?"Memuat laporan…":"Mode lokal: data tersimpan di browser ini.";
const cloud=new Map(),recordRevs=new Map(),recordJobs=new Map();
const rk=(k,id)=>k+":"+id;
const save=()=>{if(!live)ls.set(KEY,db);};
function mergeRecord(x){
  const list=x.kind==="activity"?db.activities:db.programs,at=list.findIndex(a=>a.id===x.record.id);
  if(at<0)list.push(x.record);else list[at]=x.record;
  recordRevs.set(rk(x.kind,x.record.id),x.revision);
}
async function loadRecords(){
  try{(await CEDCPilot.bridge(google,"pilotRecords")).forEach(mergeRecord);recordsLoaded=true;render();}
  catch{snack("Catatan server belum bisa dimuat. Muat ulang sebelum mengubah data.");}
}
function persist(kind,record,extra){
  if(!live)return Promise.resolve();
  if(!recordsLoaded||basi)return Promise.reject(new Error("Tunggu data diperbarui dari server sebentar, lalu coba lagi."));
  const k=rk(kind,record.id),snapshot=JSON.parse(JSON.stringify(record));
  const task=(recordJobs.get(k)||Promise.resolve()).then(async()=>{
    const saved=await CEDCPilot.bridge(google,"pilotSaveRecord",{kind,record:snapshot,revision:recordRevs.get(k)||0,...(extra||{})});
    recordRevs.set(k,saved.revision);
    if(saved.record&&kind==="activity"){
      const syncFields=t=>{
        if(saved.record.eventId)t.eventId=saved.record.eventId;
        if(saved.record.driveFolderId!==undefined)t.driveFolderId=saved.record.driveFolderId;
        if(saved.record.driveFolderUrl!==undefined)t.driveFolderUrl=saved.record.driveFolderUrl;
        if(saved.record.reminderSentAt!==undefined)t.reminderSentAt=saved.record.reminderSentAt;
        if(Array.isArray(saved.record.bukti))t.bukti=saved.record.bukti;
      };
      const a=act(saved.record.id);
      if(a)syncFields(a);
      if(record&&record!==a)syncFields(record);
    }
    if(saved.calendar?.message)snack(saved.calendar.message);
  });
  recordJobs.set(k,task);task.finally(()=>{if(recordJobs.get(k)===task)recordJobs.delete(k);}).catch(()=>{});
  return task;
}
const stored=a=>recordRevs.has(rk("activity",a.id));
function mergeCloud(rec){
  cloud.set(rec.report.id,rec);if(!prg(rec.program.id))db.programs.push(rec.program);
  const at=db.reports.findIndex(x=>x.id===rec.report.id);if(at<0)db.reports.push(rec.report);else db.reports[at]=rec.report;
}
// v15: data awal juga membawa status aplikasi terpasang dan kunci sesi "Masuk dengan Google" (server Masuk.gs).
const BOOT=globalThis.PORTAL_BOOT||null;// 13 Des: aplikasi mandiri (GitHub Pages) menyiapkan PORTAL_BOOT; di Apps Script tidak ada.
const AWAL_APP=BOOT?{app:true,aktif:true,kunci:BOOT.kunci||"",baru:false,gagal:false}:(()=>{try{const d=JSON.parse(document.getElementById("awal")?.textContent||"");return {app:!!d.app,aktif:!!d.masukAktif,kunci:typeof d.kunci==="string"?d.kunci:"",baru:!!d.kunciBaru,gagal:!!d.kunciGagal};}catch{return {app:false,aktif:false,kunci:"",baru:false,gagal:false};}})();
globalThis.PORTAL_KUNCI=AWAL_APP.kunci;
function readAwal(){
  try{const d=BOOT?BOOT.awal:JSON.parse(document.getElementById("awal")?.textContent||"");return d&&d.ok&&d.session&&Array.isArray(d.records)&&Array.isArray(d.reports)?d:null;}
  catch{return null;}
}
async function loadCloud(){
  try{(await CEDCPilot.bridge(google,"pilotReports")).forEach(mergeCloud);cloudReady=true;cloudMsg="Tersimpan di Google Sheets";}
  catch(err){cloudMsg="Laporan server belum bisa dimuat: "+String(err?.message||err).slice(0,160);}
  render();
}

/* akses data */
const owned=()=>unit!=="ANALIS"&&!denied;
const isAdmin=()=>!!(sess?.admin||String(sess?.email||"").toLowerCase()==="pusatkarir@unprimdn.ac.id");
const activePustaka=()=>(Array.isArray(db.pustaka)?db.pustaka:[]).filter(x=>x&&x.status==="active").sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||String(a.label||"").localeCompare(String(b.label||""),"id"));
const pustakaById=fid=>(Array.isArray(db.pustaka)?db.pustaka:[]).find(x=>x&&x.field_id===fid)||null;
const act=id=>db.activities.find(a=>a.id===id);
const prg=id=>db.programs.find(p=>p.id===id);
const programs=()=>db.programs.filter(p=>unit==="ANALIS"||p.unit===unit).sort((a,b)=>a.name.localeCompare(b.name,"id"));
const related=a=>owned()&&!!a&&a.unit===unit;
let off=new Set(ls.get(FKEY,[]));
const pubAll=()=>db.activities.filter(a=>a.published&&a.kind!=="draft"&&!a.liveKey);
const pub=()=>pubAll().filter(a=>!off.has(a.unit));
const onDay=(list,d)=>list.filter(a=>a.day===d).sort((x,y)=>x.start.localeCompare(y.start));
const mine=f=>owned()?db.activities.filter(a=>a.unit===unit&&f(a)):[];
const calDrafts=()=>mine(a=>a.kind==="draft"&&a.source==="calendar"&&a.status==="scheduled").sort((x,y)=>(x.day+x.start).localeCompare(y.day+y.start));
const queue=()=>mine(a=>a.status!=="cancelled"&&((a.kind==="draft"&&a.source!=="calendar")||(a.published&&a.kind==="report"&&!a.program)));
const waiting=()=>mine(a=>!a.published&&a.kind!=="draft"&&a.status!=="cancelled");
const needResult=()=>mine(a=>a.published&&a.kind==="report"&&a.program&&a.status==="scheduled"&&a.day<today());
const reportOf=(p,mo)=>db.reports.find(r=>r.program===p?.id&&r.month===mo);
// Jadwal bulan aktif (13 Des 2026, sheets/jadwal.js): program tidak aktif tidak tampil di Laporan, Perlu tindakan, dan hitungan n/m.
const JD=globalThis.CEDC_JADWAL;
const progAlasan=(p,mo)=>JD.alasan(p?.jadwal,mo,{kegiatan:JD.kegiatanDi(db.activities,p.id,mo).length,laporan:!!reportOf(p,mo)});
const progsDue=mo=>programs().filter(p=>progAlasan(p,mo)!==null);
const progsOff=mo=>programs().filter(p=>progAlasan(p,mo)===null);
function rows(p,mo){
  const r=reportOf(p,mo),st=r&&cloud.get(r.id),CI=globalThis.CEDC_INDIKATOR;
  return m.rollup(db,p,mo,r).map(i=>{const snap=st?.rows?.find(x=>x.id===i.id);return snap&&i.eligible===0&&snap.eligible>0&&(["COUNT","SUM"].includes(i.method)||CI?.otomatisUnik?.(i.id))?{...i,...snap}:i;});
}
function pstat(p,mo){if(!reportOf(p,mo))return["late","Belum"];return rows(p,mo).every(i=>i.status==="Lengkap")?["ok","Lengkap"]:["wait","Sebagian"];}
const types={agenda:"Agenda saja",report:"Akan dilaporkan",draft:"Draf"};
const statuses={scheduled:"Terjadwal",done:"Terlaksana",cancelled:"Dibatalkan"};

// ===== 03_navigasi.js
// Navigasi dengan riwayat (tombol Back browser): google.script.history di Apps Script, history API di mode lokal.
let route={p:"beranda"},view=ls.get(VKEY,"minggu"),mcal=today().slice(0,7),draft={},panelId="",pmode="",lastDrop="",active="",H0=7,H1=20;
const PAGES=["beranda","kegiatan","buat","laporan"],VIEWS=["bulan","minggu","hari","jadwal"];
const hist=live&&google.script.history?google.script.history:null;
function norm(st){
  const r={...(st||{})};if(!PAGES.includes(r.p))r.p="beranda";
  if(r.p==="kegiatan"){r.v=VIEWS.includes(r.v)?r.v:view;r.d=/^\d{4}-\d{2}-\d{2}$/.test(r.d||"")?r.d:today();}
  if(r.p==="laporan")r.m=/^\d{4}-\d{2}$/.test(r.m||"")?r.m:today().slice(0,7);
  return r;
}
function go(st,opt={}){
  route=norm(st);if(route.p==="kegiatan"){view=route.v;ls.set(VKEY,view);mcal=route.d.slice(0,7);}
  if(opt.push!==false){if(hist)hist.push(route,{},route.p);else try{history.pushState(route,"","#"+route.p);}catch{}}
  document.body.classList.remove("drawer-on","search-on");
  closePanel();render();if(opt.top!==false)scrollTo({top:0});
}
if(hist)hist.setChangeHandler(e=>{if(hpMode){hpFromState(e.state);return;}route=norm(e.state&&e.state.p?e.state:{p:"beranda"});closePanel();render();});
else addEventListener("popstate",e=>{if(hpMode){hpFromState(e.state);return;}route=norm(e.state||{p:location.hash.slice(1)});closePanel();render();});

function render(){
  if(hpMode){hpRender();return;}
  $$("[data-go]").forEach(b=>{const on=b.dataset.go===route.p&&b.closest(".nav,.botnav");on?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current");});
  $("#fab").hidden=!owned();$("#mfab").hidden=!owned()||route.p==="buat";
  $("#unitDot").style.setProperty("--c",unit==="ANALIS"?"var(--ol)":cv(unit));akunPill();
  document.title=({beranda:"Beranda",kegiatan:"Kegiatan",buat:"Buat kegiatan",laporan:"Laporan bulanan"})[route.p]+" · Portal CEDC UNPRI";
  drawer();
  if(denied){main.innerHTML='<section class="deny page"><h1>Akses <b>ditolak</b></h1><p class="lede">'+esc(denied)+'</p></section>';return;}
  if(live&&!sess){main.innerHTML='<section class="page">'+skel(4)+'</section>';return;}
  main.innerHTML='<section class="page" id="p-'+route.p+'">'+({beranda,kegiatan,buat,laporan})[route.p]()+'</section>';
  if(route.p==="buat")edSync();
  if(route.p==="kegiatan")gridScroll();
  if(panelId&&!panel.hidden)detail();
}
function drawer(){
  $("#keHp").hidden=hpPref!=="web";
  const n=todoItems().filter(x=>x.count).length;$("#navTodo").hidden=!n;$("#navTodo").textContent=n;
  const sel=route.p==="kegiatan"?route.d:"",td=today(),has=new Set(pub().map(a=>a.day)),start=monStart(mcal+"-01");
  let g='<div class="hd">'+fMonth(mcal)+'<span><button type="button" data-mcal="-1" aria-label="Bulan sebelumnya">'+I.l+'</button><button type="button" data-mcal="1" aria-label="Bulan berikutnya">'+I.r+'</button></span></div><div class="g">'+["S","S","R","K","J","S","M"].map(d=>'<span class="w">'+d+'</span>').join("");
  for(let i=0;i<42;i++){
    const d=add(start,i);if(i>=35&&d.slice(0,7)!==mcal)break;
    const cls=[d.slice(0,7)!==mcal?"o":"",d===td?"td":"",d===sel?"sel":"",has.has(d)?"has":""].join(" ").trim();
    g+='<button type="button" data-day="'+d+'" class="'+cls+'" aria-label="'+fDay(d)+'">'+dnum(d)+'</button>';
  }
  $("#mcal").innerHTML=g+'</div>';
  $("#units").innerHTML=UNITS.map(u=>'<li><label style="--c:'+cv(u)+'" title="'+UNAME[u]+'"><input type="checkbox" value="'+u+'"'+(off.has(u)?"":" checked")+'>'+u+'<small>'+(u===unit?"unit Anda":"")+'</small></label></li>').join("");
}

// ===== 04_beranda.js
// Halaman Beranda: sapaan, angka ringkas, Perlu tindakan, Agenda bersama, ringkasan laporan.
const tear=s=>'<svg class="tear" viewBox="0 0 96 104" aria-hidden="true"><use href="#tearoff"/><text x="48" y="33" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">'+B3[mnum(s)].toUpperCase()+'</text><text x="44" y="76" text-anchor="middle" font-size="34" font-weight="600" fill="#3D107A">'+dnum(s)+'</text></svg>';
function greet(){const h=Math.floor(nowMin()/60);return h<11?"Selamat pagi":h<15?"Selamat siang":h<18?"Selamat sore":"Selamat malam";}
function todoItems(){
  if(!owned()||!recordsLoaded)return[];
  const out=[],au=programs().find(x=>/^Audiensi/i.test(x.name));
  calDrafts().forEach(a=>out.push({count:1,u:a.unit,t:"Undangan tamu luar: "+a.title,s:"Dari kalender Pusat Karir · "+fShort(a.day)+", "+hm(a.start),
    acts:(au?btn("Catat sebagai Audiensi",'data-audiensi="'+esc(a.id)+'" data-program="'+esc(au.id)+'"',"fill"):"")+btn("Abaikan",'data-dismiss-draft="'+esc(a.id)+'"')+btn("Tinjau",'data-open="'+esc(a.id)+'"',"text")}));
  waiting().forEach(a=>out.push({count:1,u:a.unit,t:a.title,s:a.meet==="failed"?"Google Meet gagal dibuat · belum terbit":"Menyiapkan Google Meet · belum terbit",acts:btn("Buka",'data-open="'+esc(a.id)+'"',"tonal")}));
  queue().forEach(a=>out.push({count:1,u:a.unit,t:a.title,s:(a.kind==="draft"?"Draf":"Akan dilaporkan, belum terhubung ke program")+" · "+fShort(a.day),acts:btn("Hubungkan ke program",'data-open="'+esc(a.id)+'"',"tonal")}));
  needResult().forEach(a=>out.push({count:1,u:a.unit,t:a.title+" belum dicatat hasilnya",s:fShort(a.day)+" · "+(prg(a.program)?.name||""),acts:btn("Catat hasil",'data-result-id="'+esc(a.id)+'"',"tonal")}));
  const td=today(),dd=dnum(td),mo=dd<=5?addMonth(td.slice(0,7),-1):td.slice(0,7);
  if(dd<=5||dd>=20){
    const miss=progsDue(mo).filter(p=>!reportOf(p,mo)).length;
    if(miss)out.push({count:0,u:unit,t:miss+" program belum dilaporkan untuk "+fMonth(mo),s:"Batas 5 "+fMonth(addMonth(mo,1)),acts:btn("Isi laporan",'data-go="laporan" data-m="'+mo+'"',"tonal")});
  }
  return out;
}
function statsRow(td,week,ps,done,pc){
  const dl=addMonth(td.slice(0,7),1)+"-05",left=Math.round((D(dl)-D(td))/864e5);
  return '<div class="stats"><button class="stat" type="button" data-go="kegiatan" data-v="minggu"><span class="k">Agenda pekan ini</span><span class="v">'+week.length+' <small>kegiatan</small></span><span class="mt">'+(unit==="ANALIS"?"semua unit":week.filter(a=>a.unit===unit).length+" dari unit Anda")+'</span></button>'+
   '<button class="stat" type="button" data-go="laporan"><span class="k">Laporan '+BULAN[mnum(td)]+'</span><span class="v">'+(recordsLoaded?done:"-")+'<small> dari '+ps.length+' program</small></span><span class="bar2"><i style="width:'+pc+'%"></i></span></button>'+
   '<div class="stat"><span class="k">Batas laporan '+BULAN[mnum(td)]+'</span><span class="v">5 '+B3[mnum(dl)]+'</span><span class="mt">'+left+' hari lagi</span></div></div>';
}
function todoCard(){
  const t=todoItems();
  return '<section class="todo" id="todo"><div class="hd2"><h2>Perlu tindakan'+(t.length?' <span>'+t.length+'</span>':'')+'</h2>'+(live&&unit==="IRU"?btn("Periksa undangan baru",'data-act="scan"',"text"):"")+'</div>'+
    (!recordsLoaded?skel(2):t.length?'<ul class="tlist">'+t.map(x=>'<li><span class="uav" style="--c:'+cv(x.u)+'">'+x.u+'</span><span><span class="tt">'+esc(x.t)+'</span><br><span class="mt">'+esc(x.s)+'</span></span><span class="acts">'+x.acts+'</span></li>').join("")+'</ul>':empty("Semua beres","Tidak ada yang menunggu tindakan unit Anda."))+'</section>';
}
function beranda(){
  const td=today(),ws=monStart(td),mo=td.slice(0,7);
  const week=pubAll().filter(a=>a.day>=ws&&a.day<=add(ws,6)&&a.status!=="cancelled");
  const ps=progsDue(mo),done=ps.filter(p=>reportOf(p,mo)).length,pc=ps.length?Math.round(done/ps.length*100):0;
  const who=unit==="ANALIS"?"tim CEDC":"tim "+unit;
  let h='<div class="hero"><div><h1>'+greet()+', <b>'+esc(who)+'</b></h1><p class="lede">'+fDay(td)+(unit==="ANALIS"?" · CEDC, semua unit":" · "+esc(UNAME[unit]))+' · '+week.length+' kegiatan pekan ini</p></div>'+tear(td)+'</div>';
  h+=statsRow(td,week,ps,done,pc)+(owned()?todoCard():"");
  const list=pub().filter(a=>a.day>=td&&a.day<=add(td,13)&&a.status!=="cancelled"),days=[...new Set(list.map(a=>a.day))].sort().slice(0,5);
  h+='<div class="cols"><section><div class="hd2"><h2>Agenda bersama</h2>'+btn("Buka kalender",'data-go="kegiatan"',"text")+'</div>'+
    (!recordsLoaded?skel(3):days.length?'<div>'+days.map(d=>dayRow(d,onDay(list,d))).join("")+'</div>':empty("Belum ada agenda","Tidak ada kegiatan terbit dua pekan ke depan"+(off.size?" untuk unit yang dicentang.":".")))+'</section>';
  h+='<section><div class="hd2"><h2>Laporan '+BULAN[mnum(td)]+'</h2>'+btn(owned()?"Isi laporan":"Buka laporan",'data-go="laporan"',"text")+'</div>'+
    (!recordsLoaded?skel(3):'<div class="ring" style="--v:'+pc+'"><div><b>'+done+'/'+ps.length+'</b><small>program dilaporkan</small></div></div><ul class="plist">'+ps.slice(0,8).map(p=>{const [c,l]=pstat(p,mo);return '<li><button type="button" data-go="laporan" data-prog="'+esc(p.id)+'"><span>'+esc(p.name)+(unit==="ANALIS"?' <span class="mt">· '+p.unit+'</span>':'')+'</span><span class="tag '+c+'">'+l+'</span></button></li>';}).join("")+'</ul>'+(ps.length>8?'<p class="note">dan '+(ps.length-8)+' program lain di halaman Laporan.</p>':''))+'</section></div>';
  return h;
}
function dayRow(d,list){
  const td=today();
  const ev=a=>'<button class="ev'+(a.status==="cancelled"?" x":"")+'" type="button" data-open="'+esc(a.id)+'" style="--c:'+cv(a.unit)+'"><span class="uav">'+a.unit+'</span><span><span class="tt">'+esc(a.title)+'</span><br><span class="mt">'+hm(a.start)+' sampai '+hm(a.end)+(a.location?" · "+esc(a.location):"")+(a.meet==="ready"?" · Google Meet":"")+(owned()&&a.unit!==unit&&(a.guests||[]).includes(unit)?" · unit Anda diundang":"")+'</span></span>'+(a.status==="done"?'<span class="tag ok">Terlaksana</span>':a.status==="cancelled"?'<span class="tag mute">Dibatalkan</span>':'<span></span>')+'</button>';
  return '<div class="day'+(d===td?" td":"")+'"><div class="dn"><small>'+H3[dow(d)]+'</small><b>'+dnum(d)+'</b>'+(d.slice(0,7)!==td.slice(0,7)?'<em>'+B3[mnum(d)]+'</em>':'')+'</div><div>'+list.map(ev).join("")+'</div></div>';
}

// ===== 05_kegiatan.js
// Halaman Kegiatan: tampilan Bulan, Minggu, Hari, Jadwal (seperti Google Calendar).
const PX=48;
function rangeTitle(v,d){
  if(v==="bulan")return fMonth(d.slice(0,7));
  if(v==="hari")return fDay(d);
  if(v==="jadwal")return "Mulai "+dnum(d)+" "+BULAN[mnum(d)]+" "+d.slice(0,4);
  const a=monStart(d),b=add(a,6);
  if(a.slice(0,7)===b.slice(0,7))return dnum(a)+" sampai "+dnum(b)+" "+fMonth(b.slice(0,7));
  return dnum(a)+" "+B3[mnum(a)]+(a.slice(0,4)!==b.slice(0,4)?" "+a.slice(0,4):"")+" sampai "+dnum(b)+" "+B3[mnum(b)]+" "+b.slice(0,4);
}
function kegiatan(){
  const {v,d}=route;
  let h='<div class="tool">'+btn("Hari ini",'data-nav="0"')+'<button class="icon-btn" type="button" data-nav="-1" aria-label="Sebelumnya">'+I.l+'</button><button class="icon-btn" type="button" data-nav="1" aria-label="Berikutnya">'+I.r+'</button><h1 id="calTitle">'+rangeTitle(v,d)+'</h1>'+
    '<div class="seg" role="group" aria-label="Tampilan">'+VIEWS.map(x=>'<button type="button" data-view="'+x+'" aria-pressed="'+(x===v)+'">'+x[0].toUpperCase()+x.slice(1)+'</button>').join("")+'</div></div>';
  const cd=recordsLoaded?calDrafts():[],q=recordsLoaded?queue().length+waiting().length:0;
  if(cd.length)h+='<div class="banner"><span><b>'+cd.length+' undangan tamu luar</b> dari kalender Pusat Karir menunggu dicatat. Draf tidak tampil di kalender sampai dicatat.</span>'+btn("Tinjau",'data-open="'+esc(cd[0].id)+'"',"tonal")+'</div>';
  else if(q)h+='<div class="banner"><span><b>'+q+' kegiatan</b> unit Anda perlu ditinjau.</span>'+btn("Lihat di Beranda",'data-go="beranda"',"tonal")+'</div>';
  if(!recordsLoaded)return h+skel(6);
  return h+(v==="bulan"?monthGrid(d):v==="jadwal"?schedule(d):timeGrid(v==="hari"?[d]:Array.from({length:7},(_,i)=>add(monStart(d),i))));
}
// Jalur untuk kegiatan yang bertumpuk: tiap kelompok tumpang tindih dibagi ke kolom berdampingan.
function lanes(list){
  const ev=list.map(a=>({a,s:mins(a.start),e:Math.max(mins(a.end),mins(a.start)+20)})).sort((x,y)=>x.s-y.s||y.e-x.e);
  const out=[];let group=[],end=-1;
  const flush=()=>{const cols=[];group.forEach(g=>{let c=cols.findIndex(t=>t<=g.s);if(c<0){c=cols.length;cols.push(0);}cols[c]=g.e;g.c=c;});group.forEach(g=>{g.n=cols.length;out.push(g);});group=[];};
  ev.forEach(g=>{if(g.s>=end&&group.length)flush();group.push(g);end=Math.max(end,g.e);});
  if(group.length)flush();
  return out;
}
function block(g){
  const a=g.a,top=(g.s-H0*60)/60*PX,ht=Math.max(20,(g.e-g.s)/60*PX-2),sh=ht<44,w=100/g.n;
  const body=sh?", "+hm(a.start):'<br>'+hm(a.start)+'-'+hm(a.end)+(ht>66?'<br>'+a.unit+(a.location?" · "+esc(a.location):""):'');
  return '<button type="button" class="blk'+(sh?" sh":"")+(a.id===lastDrop?" drop":"")+'" data-open="'+esc(a.id)+'" style="--c:'+cv(a.unit)+';top:'+top+'px;height:'+ht+'px;left:calc('+(g.c*w)+'% + 3px);width:calc('+w+'% - 6px)" title="'+esc(a.title)+'"><b>'+esc(a.title)+'</b>'+body+'</button>';
}
function timeGrid(days){
  const td=today(),list=pub().filter(a=>a.status!=="cancelled"),vis=list.filter(a=>days.includes(a.day));
  H0=Math.min(7,...vis.map(a=>Math.floor(mins(a.start)/60)));H1=Math.min(24,Math.max(20,...vis.map(a=>Math.ceil(mins(a.end)/60))));
  const hrs=H1-H0,nm=nowMin();
  let h='<div class="grid-wrap" id="gw"><div class="tg" style="--n:'+days.length+';--cw:'+(days.length>1?"96px":"200px")+';--h:'+hrs+'"><div class="corner"></div>';
  h+=days.map(d=>'<div class="wh'+(d===td?" td":"")+'"><small>'+H3[dow(d)]+'</small><button type="button" data-day-v="'+d+'" aria-label="Buka '+fDay(d)+'">'+dnum(d)+'</button></div>').join("");
  h+='<div class="hrs">'+Array.from({length:hrs-1},(_,i)=>'<span style="top:'+(i+1)*PX+'px">'+String(H0+i+1).padStart(2,"0")+'.00</span>').join("")+'</div>';
  h+=days.map(d=>{
    const now=d===td&&nm>=H0*60&&nm<=H1*60?'<div class="now" style="top:'+((nm-H0*60)/60*PX)+'px"></div>':'';
    return '<div class="col'+(dow(d)%6===0?" we":"")+(d===td&&days.length>1?" today":"")+'" data-slot="'+d+'">'+now+lanes(onDay(list,d)).map(block).join("")+'</div>';
  }).join("");
  lastDrop="";
  return h+'</div></div>'+(owned()?'<p class="note">Klik slot kosong untuk membuat kegiatan di jam itu. Warna blok mengikuti unit penyelenggara.</p>':'');
}
function gridScroll(){
  const g=$("#gw");if(!g)return;
  const thisWeek=route.v==="minggu"?monStart(route.d)===monStart(today()):route.d===today();
  g.scrollTop=thisWeek?Math.max(0,(nowMin()/60-H0-2)*PX):(8-H0)*PX;
}
function monthGrid(d){
  const ym=d.slice(0,7),start=monStart(ym+"-01"),td=today(),list=pub().filter(a=>a.status!=="cancelled");
  let h='<div class="mg">'+["Sen","Sel","Rab","Kam","Jum","Sab","Min"].map(x=>'<div class="w">'+x+'</div>').join("");
  for(let i=0;i<42;i++){
    const x=add(start,i);if(i===35&&x.slice(0,7)!==ym)break;const ev=onDay(list,x);
    h+='<div class="c'+(i%7===0?" c0":"")+(x.slice(0,7)!==ym?" o":"")+(x===td?" td":"")+'" data-slot="'+x+'"><button class="n" type="button" data-day-v="'+x+'" aria-label="'+fDay(x)+'">'+dnum(x)+'</button>'+
      ev.slice(0,3).map(a=>'<button type="button" class="chipev" data-open="'+esc(a.id)+'" style="--c:'+cv(a.unit)+'" title="'+esc(a.title)+'"><span class="dot"></span><span><span class="t">'+hm(a.start)+' </span>'+esc(a.title)+'</span></button>').join("")+
      (ev.length>3?'<button type="button" class="more" data-day-v="'+x+'">+'+(ev.length-3)+' lainnya</button>':'')+'</div>';
  }
  return h+'</div>';
}
function schedule(d){
  const list=pub().filter(a=>a.day>=d&&a.day<=add(d,30)),days=[...new Set(list.map(a=>a.day))].sort();
  return days.length?'<div class="sched">'+days.map(x=>dayRow(x,onDay(list,x))).join("")+'</div>':empty("Tidak ada kegiatan","Belum ada kegiatan terbit 30 hari mulai tanggal ini.");
}

// ===== 06_buat.js
// Halaman Buat kegiatan: formulir + pratinjau kolom hari Master Agenda (bentrok jadwal terlihat).
function buat(){
  const crumb='<div class="crumb"><button type="button" data-go="beranda">Beranda</button>›<span>Buat kegiatan</span></div>';
  if(!owned())return crumb+'<h1>Akses <b>baca saja</b></h1><p class="lede">Pilih unit Anda di bilah atas untuk membuat kegiatan.</p>';
  const f=draft;f.day ||= route.d||add(today(),1);f.start ||= route.s||"09:00";f.end ||= route.e||tstr(Math.min(mins(f.start)+60,23*60+30));
  const chips=tamuDari(unit).map(u=>'<label class="fchip" style="--c:'+cv(u)+'" title="'+UNAME[u]+'"><input type="checkbox" name="guests" value="'+u+'"'+((f.guests||[]).includes(u)?" checked":"")+'><span class="dot"></span>'+u+'</label>').join("");
  return crumb+'<form class="ed" id="activity-form" autocomplete="off"><div>'+
   '<input class="ttl-in" id="kt" name="title" placeholder="Tambahkan judul kegiatan" aria-label="Judul kegiatan" maxlength="100" required value="'+esc(f.title)+'">'+
   '<div class="rowf">'+I.clock+'<div class="line"><div class="fld w-date"><input type="date" id="kd" name="day" required value="'+esc(f.day)+'"><label for="kd">Tanggal</label></div><div class="fld w-time"><input type="time" id="k1" name="start" step="900" required value="'+esc(f.start)+'"><label for="k1">Mulai (WIB)</label></div><div class="fld w-time"><input type="time" id="k2" name="end" step="900" required value="'+esc(f.end)+'"><label for="k2">Selesai (WIB)</label></div></div></div>'+
   '<div class="rowf">'+I.pin+'<div class="fld"><input id="kl" name="location" maxlength="150" placeholder=" " value="'+esc(f.location)+'"><label for="kl">Lokasi (opsional)</label></div></div>'+
   '<div class="rowf">'+I.cam+'<label class="sw"><span><b class="w5">Tambahkan Google Meet</b><br><span class="mt" id="meetHint"></span></span><input type="checkbox" id="km" name="wantMeet"'+(f.wantMeet?" checked":"")+'></label></div>'+
   '<div class="rowf">'+I.doc+'<div><div class="mt lab">Masuk laporan program?</div><div class="seg segr" role="radiogroup" aria-label="Masuk laporan program?"><label><input type="radio" name="lapor" value="0"'+(f.lapor?"":" checked")+'>Agenda saja</label><label><input type="radio" name="lapor" value="1"'+(f.lapor?" checked":"")+'>Dilaporkan</label></div>'+
   '<div class="line mt12" id="progRow"'+(f.lapor?"":" hidden")+'><div class="fld w-full"><select id="kp" name="program"><option value="">Pilih nanti dari detail kegiatan</option>'+programs().map(p=>'<option value="'+esc(p.id)+'"'+(p.id===f.program?" selected":"")+'>'+esc(p.name)+'</option>').join("")+'</select><label for="kp">Program</label></div>'+btn(I.plus+"Program baru",'data-act="new-program-ed"',"text")+'</div></div></div>'+
   '<div class="rowf">'+I.ppl+'<div><div class="mt lab">Undang unit · PIC unit menerima email undangan saat terbit</div><div class="fchips">'+chips+'<button type="button" class="fchip all" data-act="tamu-semua">Undang semua unit</button></div><p class="note" id="receivers"></p></div></div>'+
   '<div class="rowf">'+I.note+'<div class="fld"><textarea id="kn" name="notes" maxlength="1000" placeholder=" ">'+esc(f.notes)+'</textarea><label for="kn">Catatan (opsional)</label></div></div>'+
   '<div class="err" id="form-error" role="alert" hidden></div>'+
   '<div class="ed-acts"><span class="hint">Penyelenggara: <b>'+esc(UNAME[unit])+'</b>. Pilih "Dilaporkan" bila kegiatan masuk laporan program; programnya boleh dipilih nanti.</span>'+btn("Batal",'data-act="cancel-edit"')+'<button class="btn fill" type="submit" id="publish-activity">'+(live?"Terbitkan ke Master Agenda":"Terbitkan simulasi")+'</button></div>'+
  '</div><aside><div class="daycol"><div class="h"><b id="dcD"></b><span id="dcW"></span></div><div class="dgrid" id="dcG"></div></div><p class="note">Pratinjau di Master Agenda. Kegiatan lain di hari yang sama tampil samar supaya bentrok jadwal terlihat.</p></aside></form>';
}
function readForm(f){const d=new FormData(f);return {title:d.get("title")||"",day:d.get("day")||"",start:d.get("start")||"",end:d.get("end")||"",location:d.get("location")||"",notes:d.get("notes")||"",guests:d.getAll("guests"),wantMeet:d.has("wantMeet"),lapor:d.get("lapor")==="1",program:d.get("program")||""};}
// Terbitkan kegiatan baru (web dan HP). "Dilaporkan" langsung bertanda laporan, dengan atau tanpa program.
async function publishNew(form){
  if(form.lapor&&form.program)writableProgram(form.program);
  const a=m.publish(db,unit,uuid(),form);
  if(form.lapor){a.kind="report";a.program=form.program||"";}
  save();await persist("activity",a);return a;
}
function writableProgram(id){const p=prg(id);if(!p||p.unit!==unit)throw new Error("Program milik unit lain; pilih program unit Anda.");}
function edSync(){
  const f=$("#activity-form");if(!f)return;Object.assign(draft,readForm(f));
  const g=draft.guests;$("#progRow").hidden=!draft.lapor;
  $("#receivers").textContent=g.length?(live?"Unit diundang: "+g.join(", ")+" (undangan email dikirim ke PIC unit saat terbit).":"Penerima simulasi: "+g.join(", ")+"."):"Tidak ada unit yang diundang.";
  $("#meetHint").textContent=draft.wantMeet?(live?"Dipilih. Tautan dibuat di Master Agenda saat terbit.":"Dipilih (simulasi)."):"Opsional. Lokasi fisik tetap bisa diisi untuk acara hybrid.";
  const d=/^\d{4}-\d{2}-\d{2}$/.test(draft.day)?draft.day:today();
  $("#dcD").textContent=dnum(d);$("#dcW").innerHTML=HARI[dow(d)]+", "+dnum(d)+" "+B3[mnum(d)]+"<br>Master Agenda CEDC UNPRI";
  const others=onDay(pubAll().filter(a=>a.status!=="cancelled"),d);
  const s=mins(draft.start||"09:00"),e=Math.max(mins(draft.end||"10:00"),s+15),PXD=40;
  const h0=Math.min(8,Math.floor(s/60),...others.map(a=>Math.floor(mins(a.start)/60)));
  const h1=Math.min(24,Math.max(17,Math.ceil(e/60),...others.map(a=>Math.ceil(mins(a.end)/60))));
  const blk=(a,cls,extra="")=>{const t=(mins(a.start)-h0*60)/60*PXD,ht=Math.max(20,(Math.max(mins(a.end),mins(a.start)+15)-mins(a.start))/60*PXD-2);return '<div class="blk '+cls+'" style="--c:'+cv(a.unit)+';top:'+t+'px;height:'+ht+'px;left:4px;right:4px"><b>'+esc(a.title)+'</b>'+hm(a.start)+' sampai '+hm(a.end)+extra+'</div>';};
  let hrs="";for(let x=h0;x<=h1;x++)hrs+='<div class="hr" style="top:'+(x-h0)*PXD+'px"><span>'+String(x).padStart(2,"0")+'.00</span></div>';
  $("#dcG").style.height=(h1-h0)*PXD+"px";
  const extra=[draft.wantMeet?"Google Meet":"",esc(draft.location),g.length?"undang "+g.join(", "):""].filter(Boolean).join(" · ");
  $("#dcG").innerHTML=hrs+others.map(a=>blk(a,"other")).join("")+blk({title:draft.title.trim()||"(Tanpa judul)",unit,start:tstr(s),end:tstr(e)},"new",extra?'<br>'+extra:"");
}

// ===== 07_laporan.js
// Halaman Laporan bulanan: pita bulan, daftar program, lembar laporan, kegiatan terkait.
function monthRibbon(mo,ps,cur){
  const last=mo<cur?addMonth(mo,1):mo,months=Array.from({length:5},(_,i)=>addMonth(last,i-4));
  return '<div class="mseg"><button class="icon-btn" type="button" data-m="'+addMonth(mo,-1)+'" aria-label="Bulan sebelumnya">'+I.l+'</button><div class="seg" role="group" aria-label="Bulan">'+
    months.map(x=>{const any=ps.some(q=>reportOf(q,x));return '<button type="button" data-m="'+x+'" aria-pressed="'+(x===mo)+'">'+(any?I.ok:"")+B3[+x.slice(5,7)-1]+(x.slice(0,4)!==cur.slice(0,4)?" "+x.slice(2,4):"")+'</button>';}).join("")+'</div>'+
    (mo<cur?'<button class="icon-btn" type="button" data-m="'+addMonth(mo,1)+'" aria-label="Bulan berikutnya">'+I.r+'</button>':"")+'<span class="note nm0" id="report-storage">'+esc(cloudMsg)+'</span></div>';
}
function laporan(){
  const mo=route.m,ps=progsDue(mo),cur=today().slice(0,7);
  if(route.prog&&ps.some(p=>p.id===route.prog))active=route.prog;
  if(!ps.some(p=>p.id===active))active=ps[0]?.id||"";
  const head=owned()?btn(I.plus+"Program baru",'data-act="new-program"',"fill"):unit==="ANALIS"?btn("Unduh tabel BI",'data-act="export"'):"";
  let h='<div class="crumb"><button type="button" data-go="beranda">Beranda</button>›<span>Laporan bulanan</span></div><div class="hd2 end"><div><h1>Laporan program <b>'+fMonth(mo)+'</b></h1><p class="lede">Satu laporan per program per bulan. Kolom dari kegiatan terisi otomatis. Kosong tidak dihitung nol.</p></div>'+head+'</div>';
  h+=monthRibbon(mo,ps,cur);
  if(!recordsLoaded||(live&&!cloudReady&&cloudMsg.startsWith("Memuat")))return h+skel(5);
  if(!programs().length)return h+'<div class="card">'+empty("Belum ada program","Buat program dulu. Program tidak perlu punya agenda.")+'</div>';
  if(!ps.length)return h+'<div class="card">'+empty("Tidak ada program wajib lapor "+fMonth(mo),"Program unit ini tidak dijadwalkan bulan ini dan belum punya kegiatan terhubung.")+'</div>'+jadwalOff(mo);
  h+='<div class="lp"><ul class="pl" id="pl">'+ps.map(q=>{const [c,l]=pstat(q,mo);return '<li><button type="button" data-prog="'+esc(q.id)+'" class="'+(q.id===active?"on":"")+'"><b>'+esc(q.name)+'</b><span>'+(unit==="ANALIS"?'<span class="tag u" style="--c:'+cv(q.unit)+'">'+q.unit+'</span> ':'')+'<span class="tag '+c+'">'+l+'</span></span></button></li>';}).join("")+'</ul>';
  return h+'<div>'+reportSheet(prg(active),mo)+'</div></div>'+jadwalOff(mo);
}
function reportSheet(p,mo){
  const r=reportOf(p,mo),rs=rows(p,mo),filled=rs.filter(i=>i.status==="Lengkap").length,st=r&&cloud.get(r.id),can=owned()&&p.unit===unit;
  const linked=db.activities.filter(a=>a.program===p.id&&a.published&&(a.day.slice(0,7)===mo||(a.actual||"").slice(0,7)===mo));
  const saved=r?(st?"Tersimpan (revisi "+st.revision+")":"Tersimpan"):"Belum ada laporan tersimpan";
  let h='<form class="card" id="report-form"><h2>'+esc(p.name)+'</h2><div class="meta">'+p.unit+' · '+rs.length+' indikator · '+fMonth(mo)+' · '+saved+'</div>'+jadwalInfo(p,mo,can)+(p.goal?'<p class="note">'+esc(p.goal)+'</p>':'')+
    '<div class="lin"><i style="width:'+(rs.length?filled/rs.length*100:0)+'%"></i></div><div class="meta mb4">'+filled+' dari '+rs.length+' indikator terisi</div>'+
    (rs.length?'<div>'+rs.map(i=>indRow(i,r,can)).join("")+'</div>':'<p class="note">Program ini belum memiliki indikator. Laporan tetap bisa disimpan.</p>');
  h+=can?'<div class="fld mt16"><textarea name="notes" id="report-notes" maxlength="1000" placeholder=" ">'+esc(r?.notes)+'</textarea><label for="report-notes">Catatan bulan ini (opsional)</label></div><p class="note">Realisasi dari kegiatan mengikuti tanggal aktual (WIB), bukan tanggal jadwal.</p><div class="err" id="report-error" role="alert" hidden></div><div class="ed-acts flat"><button class="btn fill" type="submit">Simpan laporan</button></div>'
    :(r?.notes?'<p class="note">Catatan: '+esc(r.notes)+'</p>':'');
  return h+'</form><section class="rel"><h3>Kegiatan terkait · '+linked.length+'</h3>'+(linked.length?linked.map(a=>dayRow(a.actual||a.day,[a])).join(""):'<p class="note">Belum ada kegiatan yang dihubungkan ke program ini pada bulan ini.</p>')+'</section>';
}
function indRow(i,r,can){
  const CI=globalThis.CEDC_INDIKATOR,isUnik=!!(CI?.otomatisUnik?.(i.id));
  const ml=isUnik?(i.id==="CARU-P03-i2"?"Dihitung otomatis dari fakultas sasaran":"Dihitung otomatis dari peserta eksternal"):({COUNT:"Dari kegiatan · jumlah",SUM:"Dari kegiatan · total nilai",MANUAL:"Isi manual",STAGE:"Tahap"}[i.method]||i.method);
  const auto=i.method==="COUNT"||i.method==="SUM"||isUnik,ro=can?"":" readonly";
  const inp=(id,label,val,extra="")=>'<div class="fld'+extra+'"><input id="'+id+'" name="'+id+'"'+(extra?' maxlength="180"':' type="number" min="0" step="any" inputmode="decimal"')+' placeholder=" " value="'+esc(val)+'"'+ro+'><label for="'+id+'">'+label+'</label></div>';
  let h='<div class="ind"><div><div class="nm">'+esc(i.name)+'</div><div class="md">'+(auto?I.sync:"")+ml+' · '+esc(i.measure)+(i.method==="SUM"&&i.eligible?' · data '+i.have+' dari '+i.eligible+' kegiatan':'')+(i.ratio!=null?' · capaian '+fmt(i.ratio*100)+'%':'')+(i.status==="Parsial"?' <span class="tag wait">Parsial</span>':'')+'</div></div>';
  if(i.method==="STAGE")return h+inp("stage-"+i.id,"Tahap aktual",i.stage," stage")+'</div>';
  h+=inp("target-"+i.id,"Target",i.target);
  h+=!auto&&i.method==="MANUAL"?inp("actual-"+i.id,"Realisasi",i.actual):'<div class="fld"><input id="auto-'+i.id+'" readonly placeholder=" " value="'+(i.actual===null?"":esc(fmt(i.actual)))+'" title="Terisi otomatis dari kegiatan terlaksana"><label for="auto-'+i.id+'">Realisasi</label></div>';
  if(auto&&!i.eligible&&can)h+='<label class="ck zero"><input type="checkbox" name="zero-'+i.id+'"'+(r?.values?.[i.id]?.noActivity?" checked":"")+'> Belum ada kegiatan terlaksana bulan ini; konfirmasi 0</label>';
  return h+'</div>';
}
async function saveReport(p,raw,notes,button,mo=route.m){
  if(!live){m.saveReport(db,unit,p,mo,raw,notes);save();render();snack("Laporan "+p.name+" tersimpan.");return;}
  if(!cloudReady)throw new Error("Tunggu laporan server dimuat atau muat ulang halaman.");
  if(basi)throw new Error("Tunggu data diperbarui dari server sebentar, lalu coba lagi.");
  await hpBtnBusy(button,"Menyimpan laporan...",async()=>{
    const r=m.saveReport({...db,reports:[...db.reports]},unit,p,mo,raw,notes),old=cloud.get(r.id);
    const CI=globalThis.CEDC_INDIKATOR;
    const rws=m.rollup(db,p,mo,r).map(i=>{const snap=old?.rows?.find(x=>x.id===i.id);if(!snap||i.eligible||!snap.eligible||(!["COUNT","SUM"].includes(i.method)&&!CI?.otomatisUnik?.(i.id)))return i;return {...i,...snap,ratio:snap.status==="Lengkap"&&i.target>0&&snap.actual!==null?Math.min(snap.actual/i.target,1):null};});
    mergeCloud(await CEDCPilot.bridge(google,"pilotSaveReport",{program:p,report:r,rows:rws,revision:old?.revision||0}));
    render();snack("Laporan "+p.name+" tersimpan di Google Sheets.");if(typeof tnyCatat==="function")tnyCatat("Tercatat: laporan "+p.id+" ("+p.name+") bulan "+mo+" disimpan.");
  },{allowNested:true});
}

// ===== 07b_jadwal.js
// Jadwal bulan aktif program (13 Des 2026; aturan di sheets/jadwal.js): pilihan jadwal, info alasan aktif,
// daftar program tidak terjadwal + "Aktifkan bulan ini", dialog Ubah jadwal. Dipakai tampilan web dan HP.
const JALASAN={jadwal:"sesuai jadwal",kegiatan:"ada kegiatan terhubung",manual:"diaktifkan manual",laporan:"laporan sudah tersimpan",baru:"program baru bulan ini"};
const JOPSI=[["monthly","Setiap bulan","Wajib lapor tiap bulan"],["months","Bulan tertentu","Wajib lapor di bulan terpilih; bulan lain hanya bila ada kegiatan"],["activity","Sesuai kegiatan","Wajib lapor hanya di bulan yang punya kegiatan terhubung"]];
function jadwalFields(j){
  j=JD.baca(j);
  const bln='<div class="jdb"'+(j.mode==="months"?"":" hidden")+'>'+JD.B3.map((b,i)=>'<label><input type="checkbox" name="jbulan" value="'+(i+1)+'"'+(j.bulan.includes(i+1)?" checked":"")+'><span>'+b+'</span></label>').join("")+'</div>';
  return '<fieldset class="jd"><legend>Jadwal laporan</legend>'+JOPSI.map(([v,t,s])=>'<label class="jdo"><input type="radio" name="jmode" value="'+v+'"'+(j.mode===v?" checked":"")+'><span><b>'+t+'</b><small>'+s+'</small></span></label>'+(v==="months"?bln:"")).join("")+'</fieldset>';
}
// Nilai mentah formulir (tanpa validasi), untuk draf yang belum disimpan.
const jadwalMentah=form=>{const d=new FormData(form);return {mode:d.get("jmode")||"monthly",bulan:d.getAll("jbulan").map(Number)};};
function jadwalCek(raw,base){
  if(raw.mode==="months"&&!(raw.bulan||[]).length)throw new Error("Pilih minimal satu bulan, atau pilih Sesuai kegiatan.");
  return JD.baca({...JD.baca(base),mode:raw.mode,bulan:raw.bulan||[]});
}
document.addEventListener("change",e=>{if(e.target.name==="jmode"){const b=e.target.closest(".jd")?.querySelector(".jdb");if(b)b.hidden=e.target.value!=="months";}});
// Baris info jadwal pada lembar laporan program.
function jadwalInfo(p,mo,can){
  const al=progAlasan(p,mo);
  return '<div class="jinfo"><span>Jadwal: <b>'+esc(JD.teks(p.jadwal))+'</b>'+(al&&al!=="jadwal"?' · tampil '+fMonth(mo)+' karena '+JALASAN[al]:'')+'</span>'+
   (can?'<button type="button" class="jl" data-jubah="'+esc(p.id)+'">Ubah jadwal</button>'+(al==="manual"?'<button type="button" class="jl" data-jaktif="'+esc(p.id)+'" data-jm="'+mo+'" data-jon="0">Batalkan aktif bulan ini</button>':''):'')+'</div>';
}
// Program yang tidak wajib lapor di bulan mo (dilipat), dengan tombol Aktifkan bulan ini.
function jadwalOff(mo){
  const off=progsOff(mo);if(!off.length)return "";
  return '<details class="joff"><summary>'+off.length+' program tidak dijadwalkan '+fMonth(mo)+'</summary><p class="jnote">Tidak wajib lapor bulan ini. Tampil otomatis bila ada kegiatan terhubung, atau aktifkan manual bila program tetap dikerjakan.</p><ul>'+
   off.map(p=>'<li><span><b>'+esc(p.name)+'</b><small>'+(unit==="ANALIS"?esc(p.unit)+' · ':'')+esc(JD.teks(p.jadwal))+'</small></span>'+(owned()&&p.unit===unit?'<button type="button" class="jl" data-jaktif="'+esc(p.id)+'" data-jm="'+mo+'" data-jon="1">Aktifkan bulan ini</button>':'')+'</li>').join("")+'</ul></details>';
}
function jadwalForm(p){
  dlg.innerHTML='<form id="jadwal-form" data-id="'+esc(p.id)+'"><div class="dh"><button class="icon-btn" type="button" data-act="close-dlg" aria-label="Tutup">'+I.x+'</button><h2 id="dlgT">Jadwal program</h2><button class="btn fill" type="submit">Simpan</button></div><div class="db">'+
   '<p class="note m0"><b>'+esc(p.name)+'</b> · '+esc(p.unit)+'</p>'+jadwalFields(p.jadwal)+
   '<p class="note">Tenggat tetap tanggal 5 bulan berikutnya. Bulan yang laporannya sudah tersimpan tetap tampil.</p><div class="err" id="dlg-error" role="alert" hidden></div></div></form>';
  if(!dlg.open)dlg.showModal();
}
async function setJadwal(p,j,msg){
  const q={...p,jadwal:JD.baca(j)};
  await persist("program",q);Object.assign(p,q);save();
  render();snack(msg);
}
async function submitJadwal(f){
  const p=prg(f.dataset.id);if(!p)return;
  const j=jadwalCek(jadwalMentah(f),p.jadwal);
  await hpBtnBusy($('button[type="submit"]',f),"Menyimpan...",async()=>{
    await setJadwal(p,j,"Jadwal "+p.name+": "+JD.teks(j)+".");dlg.close();
  });
}
document.addEventListener("click",async e=>{
  const t=e.target.closest("[data-jubah],[data-jaktif]");if(!t||t.disabled)return;
  e.stopPropagation();
  const d=t.dataset,p=prg(d.jubah||d.jaktif);if(!p||!owned()||p.unit!==unit)return;
  if(d.jubah){jadwalForm(p);return;}
  const on=d.jon==="1";
  try{await hpBtnBusy(t,on?"Mengaktifkan...":"Membatalkan...",()=>setJadwal(p,JD.aktifkan(p.jadwal,d.jm,on),on?p.name+" aktif untuk "+fMonth(d.jm)+".":p.name+" tidak lagi aktif manual untuk "+fMonth(d.jm)+"."));}
  catch(err){fail(err);}
},true);
// Program baru: tampilkan program unit yang sudah ada dan namanya mirip, agar PIC memilih yang sudah ada (keputusan Ilman 13 Des).
function miripHtml(name){
  const p=String(name||"").trim()?HPL.mirip(name,programs().filter(x=>x.unit===unit)):null;
  return p?'<b>Sudah ada program mirip:</b> '+esc(p.name)+' ('+esc(JD.teks(p.jadwal))+'). Bila tujuannya sama, pakai program ini. <button type="button" class="jl" data-jpakai="'+esc(p.id)+'">Pakai program ini</button>':"";
}
const miripBox=name=>'<div class="jmirip" id="jMirip" aria-live="polite">'+miripHtml(name)+'</div>';
document.addEventListener("input",e=>{
  const f=e.target.form;if(e.target.name!=="name"||!f||!["program-form","hpProg"].includes(f.id))return;
  const box=$("#jMirip");if(box)box.innerHTML=miripHtml(e.target.value);
});
document.addEventListener("click",async e=>{
  const t=e.target.closest("[data-jpakai]");if(!t||t.disabled)return;
  e.stopPropagation();const pid=t.dataset.jpakai,p=prg(pid);if(!p||!owned()||p.unit!==unit)return;
  try{
    await hpBtnBusy(t,"Memilih...",async()=>{
      const top=hpMode?hpTop():null;
      if(top&&top.o==="program"){
        pdraft=null;
        if(top.from==="buat"){hdraft.program=pid;hdraft.lapor=true;hpBack(hs.st.length>=2&&hs.st[hs.st.length-2].o==="pilih"?2:1);snack("Program "+p.name+" terpilih.");return;}
        const a=act(top.aid);
        if(a&&related(a)){const u=m.classify(db,unit,{...a},"report",pid);await persist("activity",u);Object.assign(a,u);save();hpBack(1);snack("Kegiatan terhubung ke "+p.name+".");return;}
        hpBack(1);hpOpen("lengkapi",{id:pid,m:hs.m});return;
      }
      const f=$("#program-form");if(!f)return;
      const a=act(f.dataset.id);
      if(a){await classify(a.id,"report",pid);dlg.close();return;}
      if(f.dataset.from==="buat"){draft.program=pid;draft.lapor=true;dlg.close();render();snack("Program "+p.name+" terpilih.");return;}
      dlg.close();active=pid;go({p:"laporan",prog:pid,m:route.m});
    });
  }catch(err){fail(err);}
},true);

// ===== 08_panel.js
// Panel detail kegiatan di samping (di HP: lembar bawah). Semua aksi kegiatan ada di sini.
function openPanel(id,mode=""){panelId=id;pmode=mode;panel.hidden=false;document.body.classList.add("panel-on");detail();panel.scrollTop=0;$("#pclose")?.focus({preventScroll:true});}
function closePanel(){panelId="";pmode="";panel.hidden=true;panel.innerHTML="";document.body.classList.remove("panel-on");}
function inviteText(a){
  if(a.source==="calendar")return "Undangan dari kalender Pusat Karir; portal tidak mengirim ulang";
  const sent=live?a.published&&a.kind!=="draft"&&a.guests.length>0:a.invitesSent;
  if(sent)return "Unit diundang: "+a.guests.join(", ")+(live?" (undangan email ke PIC unit)":"");
  return a.guests.length?"Belum dikirim: "+a.guests.join(", "):"Tidak ada unit yang diundang";
}
function statusTag(a){
  if(a.status==="done")return '<span class="tag ok">Terlaksana'+(a.actual?" · "+fShort(a.actual):"")+'</span>';
  if(a.status==="cancelled")return '<span class="tag mute">Dibatalkan</span>';
  if(!a.published&&a.kind!=="draft")return '<span class="tag wait">Belum terbit</span>';
  return a.kind==="draft"?'<span class="tag wait">Draf</span>':'<span class="tag u" style="--c:'+cv(a.unit)+'">Terjadwal</span>';
}
function infoRows(a,p){
  const where=a.source==="calendar"&&!a.eventId?"Kalender Pusat Karir":live?"Master Agenda CEDC UNPRI":"Simulasi";
  return '<div class="kv">'+I.clock+'<div>'+fDay(a.day)+'<small>'+hm(a.start)+' sampai '+hm(a.end)+' WIB</small></div>'+
   (a.location?I.pin+'<div>'+esc(a.location)+'</div>':'')+
   I.org+'<div>'+esc(UNAME[a.unit]||a.unit)+'<small>Penyelenggara · '+esc(where)+'</small></div>'+
   I.ppl+'<div>'+esc(inviteText(a))+'</div>'+
   (p?I.doc+'<div>'+esc(p.name)+'<small>Program yang dilaporkan</small></div>':'')+
   (a.notes?I.note+'<div class="pre">'+esc(a.notes)+'</div>':'')+'</div>';
}
function meetBox(a,can){
  if(a.meet==="ready")return '<div class="box"><h3>Google Meet siap</h3><p>'+(live?"Tautan Google Meet ada di acara ini di Master Agenda CEDC UNPRI (Google Calendar).":"Simulasi: tidak ada ruang Google Meet sungguhan.")+'</p></div>';
  if(a.meet==="pending")return '<div class="box" role="status"><h3>Menyiapkan Google Meet…</h3><p>Undangan belum dikirim.</p></div>';
  if(a.meet==="failed")return '<div class="box bad"><h3>Google Meet gagal dibuat</h3><p>Agenda dan undangan belum diterbitkan.</p>'+(can?'<div class="acts">'+btn("Coba lagi",'data-meet="retry" data-id="'+esc(a.id)+'"',"fill")+btn("Terbitkan tanpa Meet",'data-meet="skip" data-id="'+esc(a.id)+'"')+'</div>':'')+'</div>';
  return "";
}
function draftBox(a){
  const au=programs().find(x=>/^Audiensi/i.test(x.name));
  return '<div class="box warn"><h3>Undangan dari kalender Pusat Karir</h3><p>Dibuat pihak luar dan dicatat otomatis sebagai draf. Pilih cara mencatatnya; undangan asli tidak berubah dan tidak ada email ke pengundang.</p><label class="ck"><input type="checkbox" id="to-agenda"> Tampilkan juga di Master Agenda (PIC unit menerima undangan email)</label><div class="acts">'+(au?btn("Catat sebagai Audiensi",'data-audiensi="'+esc(a.id)+'" data-program="'+esc(au.id)+'"',"fill"):"")+btn("Abaikan undangan ini",'data-dismiss-draft="'+esc(a.id)+'"')+'</div></div>';
}
function linkBox(a){
  const sug=m.suggestions(unit,a.title),id=esc(a.id);
  return '<div class="box"><h3>Hubungkan ke program</h3>'+(sug?'<div class="bubble"><strong>Saran</strong>Rujukan unit: '+esc(sug.name)+'. '+esc(sug.example)+'</div>':'')+
   '<form id="link-form" class="pform" data-id="'+id+'"><div class="fld"><select id="link-program" name="program" required><option value="">Pilih program</option>'+programs().map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join("")+'</select><label for="link-program">Program terdaftar</label></div><div class="acts"><button type="submit" class="btn fill">Hubungkan</button>'+btn("Buat program dari kegiatan ini",'data-new-from="'+id+'"',"text")+'</div></form>'+
   '<div class="acts mt6">'+btn("Jadikan agenda saja",'data-kind="agenda" data-id="'+id+'"',"text")+(a.kind==="draft"?btn("Tandai akan dilaporkan",'data-kind="report" data-id="'+id+'"',"text"):"")+'</div></div>';
}
function cancelBox(a){
  if(pmode!=="cancel")return '<div class="acts mt16">'+btn("Batalkan kegiatan",'data-cancel-id="'+esc(a.id)+'"',"text")+'</div>';
  const what=a.source==="calendar"&&!a.eventId?"Undangan asli di kalender Pusat Karir tidak berubah dan tidak ada email yang dikirim":"Acara di Master Agenda ikut dibatalkan";
  return '<div class="box bad"><h3>Batalkan kegiatan ini?</h3><p>'+what+(a.guests&&a.guests.length?" dan PIC unit tamu menerima email pembatalan":"")+'. Catatan kegiatan tetap ada dengan status Dibatalkan.</p><div class="acts">'+btn("Ya, batalkan",'data-cancel-confirm="'+esc(a.id)+'"',"danger")+btn("Tidak jadi",'data-cancel-back="'+esc(a.id)+'"')+'</div></div>';
}
function controls(a,p){
  let h="";
  if(live&&a.kind==="draft"&&a.source==="calendar"&&a.status==="scheduled")h+=draftBox(a);
  if(a.kind==="agenda")h+='<div class="box"><h3>Agenda saja</h3><p>Tidak masuk laporan program. Tandai bila kegiatan ini perlu dilaporkan.</p><div class="acts">'+btn("Tandai akan dilaporkan",'data-kind="report" data-id="'+esc(a.id)+'"',"fill")+'</div></div>';
  if(a.kind==="draft"||(a.kind==="report"&&!p))h+=linkBox(a);
  if(p&&a.kind==="report"&&a.published)h+=pmode==="result"?resultForm(a,p):'<div class="box"><h3>Hasil kegiatan</h3><p>Status: '+statuses[a.status]+(a.status==="done"&&a.actual?" · "+fShort(a.actual):"")+'</p><div class="acts">'+btn(a.status==="scheduled"?"Catat hasil":"Ubah hasil",'data-result-id="'+esc(a.id)+'"',a.status==="scheduled"?"fill":"out")+'</div></div>';
  return h;
}
function detail(){
  const a=act(panelId);if(!a){closePanel();return;}
  const can=related(a),p=prg(a.program);
  let h='<div class="ph"><span class="k"><span class="dot" style="--c:'+cv(a.unit)+'"></span>'+a.unit+' · '+types[a.kind]+'</span><button class="icon-btn" type="button" id="pclose" data-act="close-panel" aria-label="Tutup">'+I.x+'</button></div><h2>'+esc(a.title)+'</h2>'+statusTag(a)+infoRows(a,p)+meetBox(a,can);
  if(live&&can&&!stored(a))h+='<div class="box"><p>Kegiatan ini masih tersimpan di browser.</p><div class="acts">'+btn("Simpan kegiatan ke server",'data-store-activity="'+esc(a.id)+'"')+'</div></div>';
  if(can&&a.status!=="cancelled"&&(a.published||a.kind==="draft"))h+=controls(a,p);
  if(a.status==="cancelled")h+='<div class="box"><p>Kegiatan ini dibatalkan.'+(a.published&&live&&(a.source!=="calendar"||a.eventId)?" Acaranya di Master Agenda ikut dibatalkan.":"")+'</p></div>';
  else if(can&&live&&a.published&&a.kind!=="draft"&&a.status==="scheduled")h+=cancelBox(a);
  panel.innerHTML=h+'<div class="err" id="perr" role="alert" hidden></div>';
  if(pmode==="result")syncResult();
}
function resultForm(a,p){
  const sums=p.indicators.filter(i=>i.method==="SUM"),sel=a.status==="scheduled"?"done":a.status;
  return '<form class="box pform" id="result-form" data-id="'+esc(a.id)+'"><h3>Catat hasil · '+esc(p.name)+'</h3><div class="fld"><select id="res-status" name="status">'+Object.entries(statuses).map(([x,l])=>'<option value="'+x+'"'+(x===sel?" selected":"")+'>'+l+'</option>').join("")+'</select><label for="res-status">Status pelaksanaan</label></div>'+
   '<div class="fld"><input id="res-date" name="actual" type="date" value="'+esc(a.actual||a.day)+'"><label for="res-date">Tanggal aktual (WIB)</label></div><div id="event-values" class="pform m0">'+
   sums.map(i=>'<div class="fld"><input id="ev-'+i.id+'" name="'+i.id+'" type="number" min="0" step="any" placeholder=" " value="'+esc(a.results?.[i.id])+'"><label for="ev-'+i.id+'">'+esc(i.name)+' ('+esc(i.measure)+')</label></div>').join("")+
   (sums.length?'<p class="note m0">Kosong berarti belum diketahui. Isi 0 hanya jika nol sudah dikonfirmasi.</p>':'')+'</div><div class="acts"><button class="btn fill" type="submit">Simpan hasil</button>'+btn("Batal",'data-act="result-back"',"text")+'</div></form>';
}
function syncResult(){const s=$("#res-status");if(!s)return;const yes=s.value==="done";$("#res-date").disabled=!yes;$("#res-date").required=yes;$("#event-values").hidden=!yes;}
function finishLater(a){setTimeout(async()=>{if(a.meet!=="pending")return;m.finishMeet(a.unit,a,"ready");save();try{await persist("activity",a);}catch(e){snack(e.message);}render();snack(live?"Agenda terbit di Master Agenda dengan Google Meet.":"Simulasi: Google Meet siap dan agenda terbit.");},750);}

// ===== 09_dialog.js
// Dialog layar penuh: Program baru (dengan saran indikator) dan Bantuan.
let fieldNo=0;
function programForm(a,from){
  const sug=m.suggestions(unit,a?.title);
  const intro=from==="buat"?'Setelah disimpan, Anda kembali ke formulir kegiatan dengan program ini terpilih.':a?'Setelah disimpan, kegiatan <b>'+esc(a.title)+'</b> langsung terhubung. Tidak membuat agenda atau undangan baru.':'Program '+esc(unit)+' bisa disimpan tanpa agenda. Laporan bulanannya diisi terpisah.';
  dlg.innerHTML='<form id="program-form"'+(a?' data-id="'+esc(a.id)+'"':'')+(from?' data-from="'+from+'"':'')+'><div class="dh"><button class="icon-btn" type="button" data-act="close-dlg" aria-label="Tutup">'+I.x+'</button><h2 id="dlgT">Program baru</h2><button class="btn fill" type="submit">Simpan program</button></div><div class="db">'+
   '<p class="note m0">'+intro+'</p>'+
   '<div class="fld"><input id="new-name" name="name" required maxlength="110" placeholder=" "><label for="new-name">Nama program</label></div>'+miripBox(a?.title)+
   '<div class="fld"><input id="new-goal" name="goal" maxlength="500" placeholder=" "><label for="new-goal">Tujuan atau luaran (opsional)</label></div>'+
   jadwalFields({mode:"activity"})+
   '<div class="bubble" aria-live="polite"><strong>Saran dari contoh unit</strong><span id="suggest">'+esc(sug?"Contoh: "+sug.name+". "+sug.example:"Sebutkan luaran agar indikatornya bisa dibedakan.")+'</span>'+
   '<div class="line mt12"><div class="fld w-full"><input id="reply" maxlength="250" placeholder=" "><label for="reply">Jawaban singkat (opsional)</label></div>'+btn("Balas",'data-act="reply"',"tonal")+'</div><p id="reply-out" class="mt8"></p>'+(sug?btn("Pakai contoh indikator",'data-act="suggest"',"text"):"")+'</div>'+
   '<div class="hd2"><h3>Indikator (opsional)</h3>'+btn(I.plus+"Tambah indikator",'data-act="indicator"',"text")+'</div><div id="definitions" class="pform m0"></div>'+
   '<div class="err" id="dlg-error" role="alert" hidden></div></div></form>';
  if(!dlg.open)dlg.showModal();$("#new-name").focus();
}
function addIndicator(v=["","","MANUAL"]){
  const id=++fieldNo,t=document.createElement("div");t.className="def";
  t.innerHTML='<div class="fld"><input id="in-'+id+'" data-field="name" required maxlength="90" placeholder=" " value="'+esc(v[0])+'"><label for="in-'+id+'">Nama indikator</label></div><div class="fld"><input id="me-'+id+'" data-field="measure" required maxlength="40" placeholder=" " value="'+esc(v[1])+'"><label for="me-'+id+'">Satuan</label></div>'+
   '<div class="fld"><select id="method-'+id+'" data-field="method">'+Object.entries(m.methods).map(([k,l])=>'<option value="'+k+'"'+(k===v[2]?" selected":"")+'>'+l+'</option>').join("")+'</select><label for="method-'+id+'">Sumber realisasi</label></div><div class="fld"><input id="de-'+id+'" data-field="definition" maxlength="350" placeholder=" "><label for="de-'+id+'">Definisi atau aturan hitung (opsional)</label></div>'+
   '<div class="full acts jend">'+btn("Hapus indikator",'data-act="remove-indicator"',"text")+'</div>';
  $("#definitions").append(t);
}
function replyHint(){
  const reply=$("#reply").value.trim(),hint=m.suggestions(unit,$("#new-name").value||act($("#program-form").dataset.id)?.title);
  if(!reply)return "Tulis satu kalimat tentang tujuan atau luaran kegiatan.";
  if(/\b(sama|bagian|rutin)\b/i.test(reply)&&!/\b(tidak|bukan|beda|berbeda|baru|sendiri)\b/i.test(reply))return "Jika tujuan dan luarannya sama, pilih program terdaftar seperti "+(hint?.name||"program unit yang sesuai")+"; kegiatan ini cukup jadi rincian.";
  return "Jika punya luaran tersendiri, gunakan nama program yang spesifik lalu pilih indikator sesuai luaran tersebut. Keputusan tetap di PIC.";
}
function help(){
  const p=t=>'<p class="m0">'+t+'</p>';
  dlg.innerHTML='<div class="dh"><button class="icon-btn" type="button" data-act="close-dlg" aria-label="Tutup">'+I.x+'</button><h2 id="dlgT">Bantuan singkat</h2></div><div class="db">'+
  p('<b>Hari ini</b> berisi agenda hari ini dan besok. Arahkan kursor ke kegiatan unit Anda lalu klik <b>Lapor</b> untuk mencatat hasilnya. Kolom kanan merangkum <b>Perlu tindakan</b>, laporan bulan ini, dan pekan ini.')+
  p('<b>Kegiatan baru</b> menerbitkan acara ke Master Agenda CEDC UNPRI dan mengundang PIC unit tamu. Pilih "Dilaporkan" bila kegiatan masuk laporan program, lalu pilih atau buat programnya.')+
  p('<b>Agenda</b> menampilkan Jadwal, Hari, Minggu, atau Bulan. Centang unit di laci kiri untuk menyaring. Klik jam kosong untuk membuat kegiatan di jam itu.')+
  p('<b>Laporan</b>: satu laporan per program per bulan, paling lambat tanggal 5 bulan berikutnya. Dot menunjukkan capaian: hijau 100% ke atas, kuning 60 sampai 99%, merah di bawah 60%, cincin abu belum diisi.')+
  p('<b>Pencarian</b> mencari judul kegiatan, lokasi, unit, dan nama program. Pakai panah atas dan bawah lalu Enter.')+
  '<p class="note m0">Akun: '+esc(sess?.email||"mode lokal")+'</p></div>';
  if(!dlg.open)dlg.showModal();
}

// ===== 10_cari.js
// Pencarian sisi klien: kegiatan (judul, lokasi, unit, program) dan program. Panah atas/bawah, Enter, Esc.
const qin=$("#q"),qres=$("#qres");let qsel=-1,qitems=[];
const fold=s=>String(s||"").toLowerCase();
function mark(t,q){
  const s=String(t||""),i=fold(s).indexOf(q);
  return i<0?esc(s):esc(s.slice(0,i))+"<mark>"+esc(s.slice(i,i+q.length))+"</mark>"+esc(s.slice(i+q.length));
}
function findActs(q){
  const T=D(today());
  return db.activities.filter(a=>(a.published||related(a))&&a.status!=="cancelled"&&!a.liveKey)
    .filter(a=>[a.title,a.location,a.unit,UNAME[a.unit],prg(a.program)?.name].some(x=>fold(x).includes(q)))
    .sort((x,y)=>Math.abs(D(x.day)-T)-Math.abs(D(y.day)-T)).slice(0,6);
}
function findProgs(q){
  return db.programs.filter(p=>unit==="ANALIS"||p.unit===unit||!owned()).filter(p=>[p.name,p.unit,p.goal].some(x=>fold(x).includes(q))).slice(0,5);
}
function search(){
  const q=fold(qin.value.trim());qsel=-1;qitems=[];
  if(q.length<2){qres.hidden=true;qres.innerHTML="";qin.setAttribute("aria-expanded","false");return;}
  const acts=findActs(q),ps=findProgs(q);
  qitems=[...acts.map(a=>({a})),...ps.map(p=>({p}))];
  let h="",n=0;
  if(acts.length)h+='<div class="qg">Kegiatan</div>'+acts.map(a=>'<button type="button" role="option" data-q="'+(n++)+'"><span class="dot" style="--c:'+cv(a.unit)+'"></span><span><span class="tt">'+mark(a.title,q)+'</span><br><span class="mt">'+fShort(a.day)+', '+hm(a.start)+' · '+a.unit+(a.location?" · "+mark(a.location,q):"")+(a.kind==="draft"?" · draf":"")+'</span></span></button>').join("");
  if(ps.length)h+='<div class="qg">Program</div>'+ps.map(p=>'<button type="button" role="option" data-q="'+(n++)+'">'+I.doc+'<span><span class="tt">'+mark(p.name,q)+'</span><br><span class="mt">'+p.unit+' · laporan bulanan</span></span></button>').join("");
  if(!n)h='<p class="qe">Tidak ada kegiatan atau program yang cocok dengan "'+esc(qin.value.trim())+'".</p>';
  qres.innerHTML=h;qres.hidden=false;qin.setAttribute("aria-expanded","true");
}
function qpick(i){
  const it=qitems[i];if(!it)return;
  qres.hidden=true;qin.value="";qin.blur();document.body.classList.remove("search-on");
  if(hpMode){if(it.p)hpOpen("lengkapi",{id:it.p.id,m:today().slice(0,7)});else hpOpen("detail",{id:it.a.id});return;}
  if(it.p){go({p:"laporan",prog:it.p.id,m:route.p==="laporan"?route.m:today().slice(0,7)});return;}
  const a=it.a;
  if(a.kind==="draft"||!a.published)go({p:"beranda"});else go({p:"kegiatan",v:route.p==="kegiatan"?route.v:view,d:a.day});
  openPanel(a.id);
}
function qmove(k){
  const b=$$("[data-q]",qres);if(!b.length)return;
  qsel=(qsel+k+b.length)%b.length;
  b.forEach((x,i)=>x.setAttribute("aria-selected",String(i===qsel)));b[qsel].scrollIntoView({block:"nearest"});
}
qin.addEventListener("input",search);
qin.addEventListener("focus",search);
qin.addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"){e.preventDefault();qmove(1);}
  else if(e.key==="ArrowUp"){e.preventDefault();qmove(-1);}
  else if(e.key==="Enter"){e.preventDefault();qpick(qsel<0?0:qsel);}
  else if(e.key==="Escape"){qres.hidden=true;qin.value="";qin.blur();document.body.classList.remove("search-on");}
});
document.addEventListener("pointerdown",e=>{if(!e.target.closest("#searchBox,#searchBtn"))qres.hidden=true;});

// ===== 11_aksi.js
// Aksi: snackbar, klasifikasi kegiatan, dan penangan klik (navigasi, kalender, panel, dialog).
let undoFn=null,snackT=0;
function snack(t,undo){
  $("#snackT").textContent=t;undoFn=undo||null;$("#snackU").hidden=!undo;
  const s=$("#snack");s.classList.add("on");clearTimeout(snackT);
  snackT=setTimeout(()=>{s.classList.remove("on");undoFn=null;},undo?8000:5000);
}
function fail(e){
  const msg=String(e?.message||e||"Terjadi galat.").slice(0,300),p=$("#perr");
  if(p&&!panel.hidden){p.textContent=msg;p.hidden=false;}else snack(msg);
}
const toAgenda=()=>({toAgenda:!!$("#to-agenda")?.checked});
async function classify(id,kind,program,extra){
  const original=act(id);if(!related(original))return;
  const a=m.classify(db,unit,{...original},kind,program);
  await persist("activity",a,extra);Object.assign(original,a);save();render();
  if(!panel.hidden)detail();
  snack(kind==="agenda"?"Dijadikan agenda saja.":program?"Terhubung ke "+(prg(program)?.name||"program")+".":"Ditandai akan dilaporkan.");
}
async function dismiss(id){
  const original=act(id);if(!related(original))return;
  const before=original.status,a={...original,status:"cancelled"};
  await persist("activity",a);Object.assign(original,a);save();closePanel();render();
  snack("Undangan diabaikan.",async()=>{const b={...act(id),status:before};await persist("activity",b);Object.assign(act(id),b);save();render();});
}
function navClick(d){
  if(d.go&&hpMode){hpGo({s:"hari"});hpMain.scrollTop=0;return true;}// logo CEDC di bilah atas = ke Hari ini
  if(d.go){
    const st={p:d.go};if(d.v)st.v=d.v;if(d.m)st.m=d.m;if(d.prog)st.prog=d.prog;
    if(d.go==="buat"){draft={};}
    go(st);return true;
  }
  if(d.mcal){mcal=addMonth(mcal,+d.mcal);drawer();return true;}
  if(d.day){go({p:"kegiatan",v:route.p==="kegiatan"?route.v:view,d:d.day});return true;}
  if(d.dayV){go({p:"kegiatan",v:"hari",d:d.dayV});return true;}
  if(d.view){go({...route,v:d.view},{top:false});return true;}
  if(d.nav!==undefined&&route.p==="kegiatan"){
    const k=+d.nav,{v,d:cur}=route;
    const nd=k===0?today():v==="bulan"?addMonth(cur.slice(0,7),k)+"-01":add(cur,k*(v==="minggu"?7:v==="jadwal"?30:1));
    go({...route,d:nd},{top:false});return true;
  }
  if(d.m&&route.p==="laporan"){go({...route,m:d.m},{top:false});return true;}
  if(d.prog&&route.p==="laporan"){active=d.prog;go({...route,prog:d.prog},{top:false});return true;}
  return false;
}
function slotClick(t,e){
  if(!owned())return;
  const day=t.dataset.slot;let s="09:00";
  if(t.classList.contains("col")){const y=e.clientY-t.getBoundingClientRect().top,mn=H0*60+Math.floor(y/PX*2)*30;s=tstr(Math.max(0,Math.min(mn,23*60)));}
  draft={day,start:s,end:tstr(Math.min(mins(s)+60,23*60+30))};
  go({p:"buat",d:day,s:draft.start,e:draft.end});
}
async function activityClick(t,d){
  if(d.open){openPanel(d.open);return true;}
  if(d.resultId){openPanel(d.resultId,"result");return true;}
  if(d.audiensi){await hpBtnBusy(t,"Mencatat...",()=>classify(d.audiensi,"report",d.program,toAgenda()));return true;}
  if(d.dismissDraft){await hpBtnBusy(t,"Mengabaikan...",()=>dismiss(d.dismissDraft));return true;}
  if(d.kind){await hpBtnBusy(t,"Menyimpan...",()=>classify(d.id,d.kind,undefined,toAgenda()));return true;}
  if(d.newFrom){programForm(act(d.newFrom));return true;}
  if(d.cancelId){pmode="cancel";detail();return true;}
  if(d.cancelBack){pmode="";detail();return true;}
  if(d.cancelConfirm){
    const a=act(d.cancelConfirm);if(!related(a))return true;
    await hpBtnBusy(t,"Membatalkan...",async()=>{
      const before=a.status;a.status="cancelled";
      try{await persist("activity",a);}catch(err){a.status=before;throw err;}
      pmode="";save();render();detail();snack("Kegiatan dibatalkan.");
    });
    return true;
  }
  if(d.storeActivity){const a=act(d.storeActivity);if(!related(a))return true;await hpBtnBusy(t,"Menyimpan...",async()=>{await persist("activity",a);save();detail();snack("Kegiatan tersimpan di server.");});return true;}
  if(d.meet){
    await hpBtnBusy(t,d.meet==="retry"?"Menyiapkan Meet...":"Menerbitkan...",async()=>{
      const a=m.finishMeet(unit,act(d.id),d.meet);await persist("activity",a);save();render();detail();
      if(d.meet==="retry")finishLater(a);
    });
    return true;
  }
  return false;
}
function exportBI(){
  const url=URL.createObjectURL(new Blob([JSON.stringify(m.exportsFor(db),null,2)],{type:"application/json"})),a=document.createElement("a");
  a.href=url;a.download="cedc-bi-"+today()+".json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function actClick(t,x){
  if(x==="close-panel"){closePanel();return;}
  if(x==="result-back"){pmode="";detail();return;}
  if(x==="cancel-edit"){const dd=draft.day;draft={};go({p:"kegiatan",d:dd});return;}
  if(x==="close-dlg"){dlg.close();return;}
  if(x==="new-program"){programForm();return;}
  if(x==="tamu-semua"){const cs=$$('#activity-form input[name="guests"]'),on=cs.some(c=>!c.checked);cs.forEach(c=>{c.checked=on;});edSync();return;}
  if(x==="ke-hp"){hpSetPref("auto");hpSwitch();if(!hpMode)snack("Tampilan HP muncul otomatis di layar selebar HP.");return;}
  if(x==="new-program-ed"){const f=$("#activity-form");if(f)Object.assign(draft,readForm(f));programForm(null,"buat");return;}
  if(x==="indicator"){addIndicator();return;}
  if(x==="remove-indicator"){t.closest(".def").remove();return;}
  if(x==="suggest"){
    const hint=m.suggestions(unit,$("#new-name").value||act($("#program-form").dataset.id)?.title);
    if(hint&&$("#definitions").children.length===0)hint.defs.forEach(addIndicator);else snack("Indikator yang sudah diisi tidak diubah.");return;
  }
  if(x==="reply"){$("#reply-out").textContent=replyHint();return;}
  if(x==="export"){exportBI();return;}
  if(x==="help"){document.body.classList.remove("drawer-on");help();return;}
  if(x==="scan"){
    await hpBtnBusy(t,"Memeriksa...",async()=>{const r=await CEDCPilot.bridge(google,"portalImporSekarang");snack(r.message);if(r.baru)await loadRecords();});
  }
}
document.addEventListener("click",async e=>{
  const t=e.target.closest("button,[data-slot]");if(!t||t.disabled)return;
  const d=t.dataset;
  try{
    if(d.q!==undefined){qpick(+d.q);return;}
    if(t.tagName==="BUTTON"&&navClick(d))return;
    if(d.slot&&t.tagName!=="BUTTON"){slotClick(t,e);return;}
    if(await activityClick(t,d))return;
    if(d.act)await actClick(t,d.act);
  }catch(err){fail(err);}
});

// ===== 11b_akun.js
// Web: pill unit + foto akun di kanan atas dan menu "Lihat sebagai" (rujukan web final). (c) CEDC UNPRI.
const upill=$("#upill"),umenu=$("#umenu");
function akunPill(){
  const a=unit==="ANALIS";
  $("#unitLbl").textContent=hpUL(unit);$("#unitDot").hidden=a;
  const ic=$("#unitIc");ic.hidden=!a;if(a&&!ic.firstChild)ic.innerHTML=J.grid;
  upill.setAttribute("aria-label","Akun dan unit: "+hpUL(unit));upill.disabled=!!denied;
}
function akunTutup(fokus){if(umenu.hidden)return;umenu.hidden=true;upill.setAttribute("aria-expanded","false");if(fokus)upill.focus();}
function akunBuka(){umenu.innerHTML=akunInti(false);umenu.hidden=false;upill.setAttribute("aria-expanded","true");(umenu.querySelector(".hsee.on")||umenu.querySelector("button,a"))?.focus();}
upill.addEventListener("click",e=>{e.stopPropagation();umenu.hidden?akunBuka():akunTutup();});
umenu.addEventListener("click",e=>{
  const b=e.target.closest("[data-hunitsel]");
  if(b){e.stopPropagation();akunTutup(true);if(b.dataset.hunitsel!==unit){unitSel.value=b.dataset.hunitsel;unitSel.dispatchEvent(new Event("change"));}return;}
  if(e.target.closest("a"))akunTutup();
});
document.addEventListener("click",e=>{if(!umenu.hidden&&!umenu.contains(e.target))akunTutup();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!umenu.hidden){e.stopPropagation();akunTutup(true);}},true);

// ===== hp/00_logika.js
// Versi HP Portal CEDC: logika murni (tanpa DOM), diuji di tests/hp_logika.test.cjs.
// (c) CEDC UNPRI. Aturan dot (keputusan 7 Des 2026): hijau >=100%, kuning 60-99%, merah <60%, cincin abu = belum diisi.
const HPL=(()=>{
  // Persen capaian satu indikator (tidak dibatasi 100%); null bila target kosong/0 atau realisasi belum ada.
  const pctOf=r=>r&&r.target>0&&r.actual!==null&&r.actual!==undefined&&r.status!=="Belum dilaporkan"?Math.round(r.actual/r.target*100):null;
  // Capaian program = rata-rata capaian indikator yang punya angka.
  const capaian=rows=>{const v=(rows||[]).map(pctOf).filter(x=>x!==null);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length):null;};
  const dotCls=p=>p===null||p===undefined?"none":p>=100?"ok":p>=60?"wt":"lt";
  // Label kelengkapan netral: Kosong, "2 dari 3", Lengkap.
  const lengkap=(rows,hasReport)=>{
    const n=(rows||[]).length,f=(rows||[]).filter(r=>r.status==="Lengkap").length;
    if(!hasReport)return {label:"Kosong",done:false,filled:0,n};
    if(f===n)return {label:"Lengkap",done:true,filled:f,n};
    return {label:f?f+" dari "+n:"Kosong",done:false,filled:f,n};
  };
  const dayDiff=(a,b)=>Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/864e5);
  const toMin=s=>{const [h,m]=String(s||"0:0").split(":").map(Number);return h*60+(m||0);};
  // Kegiatan lain yang bertumpuk dengan jam (start,end) di hari yang sama, beserta menit tumpang tindihnya.
  const bentrok=(list,day,start,end,skipId)=>(list||[]).filter(a=>a.day===day&&a.id!==skipId&&a.status!=="cancelled").map(a=>({a,menit:Math.min(toMin(end),toMin(a.end))-Math.max(toMin(start),toMin(a.start))})).filter(x=>x.menit>0).sort((x,y)=>y.menit-x.menit);
  // Program dengan kata judul paling mirip (kata >= 4 huruf, tanpa kata umum). null bila tidak ada yang sama.
  const UMUM=new Set(["dan","yang","untuk","dengan","kegiatan","program","bersama","tahun","kampus","unpri","cedc"]);
  const kata=s=>new Set(String(s||"").toLowerCase().replace(/[^a-z0-9 ]+/g," ").split(/\s+/).filter(w=>w.length>=4&&!UMUM.has(w)));
  const mirip=(title,programs)=>{
    const t=kata(title);let best=null,score=0;
    (programs||[]).forEach(p=>{const s=[...kata(p.name)].filter(w=>t.has(w)||[...t].some(x=>x.length>=5&&w.length>=5&&(x.startsWith(w.slice(0,5))))).length;if(s>score){score=s;best=p;}});
    return best;
  };
  // Nilai stepper: kosong tetap kosong saat dikurangi; + dari kosong menjadi 1.
  const step=(v,k)=>{const s=String(v??"").trim();if(s==="")return k>0?"1":"";const n=Number(s);if(!Number.isFinite(n))return s;return String(Math.max(0,Math.round((n+k)*100)/100));};
  // Lembar bawah (masukan Ilman 8 Des): tinggi bebas mengikuti jari, lalu berhenti di tahap terdekat.
  // H = tinggi layar, alami = tinggi isi lembar. Tahap: tinggi isi (bila pendek), 50%, 75%, maksimum (H-40);
  // isi yang panjang tetap punya tahap rendah agar lembar bisa diturunkan bertahap, bukan langsung tertutup. Jarak minimal 48 px.
  const tahap=(H,alami)=>{
    const max=Math.max(200,H-40),lo=Math.round(Math.max(H*.3,Math.min(alami||0,H*.5)));
    const out=[];[lo,Math.round(alami||0),Math.round(H*.5),Math.round(H*.75),max].filter(x=>x>=lo&&x<=max).sort((a,b)=>a-b).forEach(x=>{if(!out.length||x-out[out.length-1]>=48)out.push(x);});
    if(out[out.length-1]!==max){if(max-out[out.length-1]<48)out[out.length-1]=max;else out.push(max);}
    return out;
  };
  // Tinggi saat menarik: di atas maksimum hanya bertambah sedikit (karet), di bawah tahap terendah lembar turun (geser).
  const tarik=(h,ts)=>{const max=ts[ts.length-1],lo=ts[0];if(h>max)return {h:max+Math.min(24,(h-max)*.2),turun:0};if(h<lo)return {h:lo,turun:lo-h};return {h,turun:0};};
  // Lepas jari: proyeksikan dengan kecepatan (px/md, positif = naik), pilih tahap terdekat, atau tutup.
  const lepas=(h,v,ts)=>{const p=h+v*160;if(p<ts[0]-90||(h<ts[0]-24&&v<-.35))return "tutup";return ts.reduce((a,b)=>Math.abs(b-p)<Math.abs(a-p)?b:a);};
  return {pctOf,capaian,dotCls,lengkap,dayDiff,bentrok,mirip,step,tahap,tarik,lepas};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=HPL;

// ===== hp/01_dasar.js
// Versi HP: mode tampilan, status layar, riwayat (tombol Back HP), dan kerangka render.
// (c) CEDC UNPRI. Rujukan visual wajib: artifak "Rancang tampilan HP portal CEDC" (10 layar, 7 Des 2026).
// Data dan server sama dengan web; hanya tampilannya yang berbeda. Atribut data-h* agar tidak bentrok dengan penangan web.
// v14: satu aplikasi dua tata letak. Di bawah 900 px versi HP; 900 px ke atas versi web (rujukan web final 7 Des):
// laci kiri, lembar bawah menjadi panel kanan 440 px, laci menyusut jadi rail di bawah 1280 px atau saat panel terbuka.
const HPKEY="cedc-portal-tampilan",hpMq=matchMedia("(min-width: 900px)"),hpMqL=matchMedia("(min-width: 1280px)");
const hpW=()=>hpMq.matches,hpVK=()=>VKEY+(hpW()?"-w":"-hp");
const hpRoot=$("#hp"),hpMain=$("#hpMain"),hpSheet=$("#hpSheet"),hpFull=$("#hpFull"),hpScrim=$("#hpScrim");
let hpMode=false,hs={s:"hari",v:"hari",d:today(),m:today().slice(0,7),st:[]},hpPending=null,hpLastS="";
const HPS=["hari","agenda","laporan","tindakan"],HPV=["jadwal","hari","minggu","bulan"],HPFULL=["program","lengkapi","cari","pustaka"];
let hpPref=ls.get(HPKEY,"auto");
const hpSetPref=v=>{hpPref=v;ls.set(HPKEY,v);};
const hpWant=()=>true;
const J={
 sun:sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
 cal:sv('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
 doc:I.doc,x:I.x,plus:sv('<path d="M12 5v14M5 12h14"/>'),
 cari:sv('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
 back:sv('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
 chr:sv('<path d="M10 6l6 6-6 6"/>',"i s"),chl:sv('<path d="M14 6l-6 6 6 6"/>',"i s"),chd:sv('<path d="M6 9l6 6 6-6"/>',"i s"),
 ok:sv('<path d="M5 12.5l4.5 4.5L19 7.5"/>',"i s"),
 warn:sv('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
 info:sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',"i s"),
 sync:I.sync,clock:I.clock,pin:I.pin,cam:I.cam,ppl:I.ppl,note:I.note,
 pen:sv('<path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/>',"i s"),
 flag:sv('<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',"i s"),
 grid:sv('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',"i s"),
 gear:sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
 out:sv('<path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9"/>'),
 dl:sv('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19h14"/>'),
 web:sv('<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M8 21h8"/>'),
 lapor:sv('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>')
};
const hpDot=(c,cls="")=>'<span class="hdot '+cls+'" style="--c:'+c+'"></span>';
const hpU=u=>'<span class="hu" style="--c:'+cv(u)+'">'+esc(u)+'</span>';
const hpTime=a=>hm(a.start)+"–"+hm(a.end);
const hpSec=(t,n)=>'<div class="hsec"><span>'+esc(t)+'</span>'+(n!==undefined&&n!==""?'<span>'+esc(n)+'</span>':'')+'</div>';
const hpEmpty=(t,s)=>'<div class="hempty">'+empty(t,s)+'</div>';
const hpBig=(label,attrs="",cls="")=>'<button type="button" class="hbig '+cls+'" '+attrs+'>'+label+'</button>';
// Pil akun: unit aktif + avatar dalam satu tombol (keputusan Ilman 7 Des 22.09). ANALIS tampil sebagai "Semua" (17 Des: "CEDC" kini unit Kepala CEDC).
const hpUL=u=>u==="ANALIS"?"Semua":u;
const HP_PORTAL="https://script.google.com/a/macros/unprimdn.ac.id/s/AKfycbzeZJ-TomUOGPxB4maTggFQjMl1n7sxXFUOb596olevF9SBT1Rxn5ZbcroMwNZP1-Y5rg/exec";
/* Keluar lalu kembali ke portal. Tanpa continue, Chrome Android (akun terikat perangkat) menampilkan pemilih akun lalu membuka Kelola akun. */
const HP_KELUAR="https://accounts.google.com/Logout?continue="+encodeURIComponent("https://appengine.google.com/_ah/logout?continue="+HP_PORTAL);
const hpAva=(cls="")=>'<span class="hav '+cls+'" style="--c:'+(unit==="ANALIS"?"var(--p)":cv(unit))+'" aria-hidden="true">'+(/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(sess?.photo||"")?'<img src="'+esc(sess.photo)+'" alt="" referrerpolicy="no-referrer">':esc((sess?.email||"L")[0].toUpperCase()))+'</span>';
const hpPill=()=>'<button type="button" class="hpill" data-hact="akun" aria-label="Akun dan unit: '+esc(hpUL(unit))+'">'+(unit==="ANALIS"?'<span class="gi">'+J.grid+'</span>':hpDot(cv(unit)))+'<b>'+esc(hpUL(unit))+'</b>'+J.chd+'<i class="hdv"></i>'+hpAva()+'</button>';
const hpTop=()=>hs.st.length?hs.st[hs.st.length-1]:null;

/* riwayat: setiap layar dan lembar masuk riwayat agar tombol Back HP menutupnya */
function hpState(){return {hp:1,s:hs.s,v:hs.v,d:hs.d,m:hs.m,st:hs.st.map(x=>({...x}))};}
function hpPush(){const st=hpState();if(hist)hist.push(st,{},"hp");else try{history.pushState(st,"","#hp-"+hs.s);}catch{}}
function hpReplace(){const st=hpState();if(hist)hist.replace(st,{},"hp");else try{history.replaceState(st,"","#hp-"+hs.s);}catch{}}
function hpNorm(x){
  const r={s:"hari",v:ls.get(hpVK(),hpW()?"minggu":"hari"),d:today(),m:today().slice(0,7),...(x||{})};
  if(!HPS.includes(r.s))r.s="hari";if(!HPV.includes(r.v))r.v="hari";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(r.d))r.d=today();if(!/^\d{4}-\d{2}$/.test(r.m))r.m=today().slice(0,7);
  r.st=Array.isArray(r.st)?r.st.filter(o=>o&&typeof o.o==="string"):[];
  return {s:r.s,v:r.v,d:r.d,m:r.m,st:r.st};
}
function hpGo(patch){hpTindOff=false;hpMP=0;hs={...hs,...patch,st:[]};if(patch.v)ls.set(hpVK(),hs.v);hpPush();hpRender();}
// Aturan UI 3: panel hanya bertumpuk bila dibuka dari DALAM panel (Detail > Lapor, Buat > Pilih > Program baru).
// Dibuka dari halaman, laci, atau pencarian: panel lama diganti (riwayat diganti, bukan ditambah),
// sehingga satu kali tutup selalu kembali ke halaman. hpNest diisi hpClick menurut asal ketukan.
let hpNest=false;
function hpOpen(o,extra,nest=hpNest){
  const it={o,...(extra||{})};
  if(!nest&&hs.st.length){hs={...hs,st:[it]};hpReplace();hpRender();return;}
  hs={...hs,st:[...hs.st,it]};hpPush();hpRender();
}
// Tutup n lapis lewat riwayat; bila browser tidak memberi kabar dalam 450 md, tutup langsung.
function hpBack(n=1,then){
  const want=hs.st.slice(0,Math.max(0,hs.st.length-n));
  if(hpPending)clearTimeout(hpPending.t);
  hpPending={then,t:setTimeout(()=>{const p=hpPending;hpPending=null;hs={...hs,st:want};hpReplace();hpRender();p?.then?.();},450)};
  try{history.go(-n);}catch{}
}
function hpFromState(x){
  hs=hpNorm(x);const p=hpPending;
  if(!p&&hs.s==="tindakan"&&!hs.st.length)hpTindOff=true; // Back dari kartu kerja: jangan buka ulang otomatis
  if(p){clearTimeout(p.t);hpPending=null;}
  hpRender();p?.then?.();
}
function hpInit(){hs=hpNorm({s:"hari"});hpReplace();}
function hpSwitch(){hpLastS="";hs={...hs,v:ls.get(hpVK(),hpW()?"minggu":"hari")};render();}
hpMq.addEventListener?.("change",hpSwitch);
let hpRz=0;addEventListener("resize",()=>{clearTimeout(hpRz);hpRz=setTimeout(()=>{if(hpLayout())hpRender();},120);});
// Aturan UI 1: laci hanya menyusut (rail) bila isi halaman tidak muat. Ruang isi = lebar layar - laci - panel kanan.
// Halaman dengan kolom jam (Agenda) butuh lebar besar; daftar (Perlu tindakan, Laporan) cukup sedikit.
// Lebar panel kanan dihitung di sini saja (--pw) agar CSS dan JS memakai angka yang sama.
const HPMIN={agenda:960,hari:880,laporan:820,tindakan:520,lengkapi:760};
function hpLayout(){
  const w=hpW(),top=hpTop(),side=w&&!!top&&!HPFULL.includes(top.o),cl=document.body.classList,W=innerWidth;
  const card=hs.s==="tindakan",over=w&&side&&!card&&W<1180,pw=!side?0:card?Math.round(Math.min(720,Math.max(440,W*.36))):440;
  const room=W-272-(over?0:pw)-(card?24:0),rail=w&&(W<1280||(side&&!over&&room<(HPMIN[hpUnder()?"lengkapi":hs.s]||880)));
  const was=cl.contains("rail")+"|"+cl.contains("wide")+"|"+cl.contains("over");
  cl.toggle("wide",w);cl.toggle("rail",rail);cl.toggle("tind",w&&card);cl.toggle("over",over);
  document.body.style.setProperty("--pw",(pw||440)+"px");
  return was!==cl.contains("rail")+"|"+cl.contains("wide")+"|"+cl.contains("over");
}

/* render */
function hpRender(){
  document.title=({hari:"Hari ini",agenda:"Agenda",laporan:"Laporan",tindakan:"Perlu tindakan"})[hs.s]+" · Portal CEDC UNPRI";
  $$("[data-hgo]",hpRoot).forEach(b=>{const on=b.dataset.hgo===hs.s||(hs.s==="tindakan"&&b.dataset.hgo==="hari");on?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current");});
  hpLayout();// kelas rail/--pw dihitung sebelum halaman digambar (hpWeekDays membacanya)
  const keep=hpLastS===hs.s+hs.v?hpMain.scrollTop:0;hpLastS=hs.s+hs.v;
  if(denied)hpMain.innerHTML='<section class="hpg"><div class="htop">'+hpLogo()+'</div><h1 class="h1">Akses ditolak</h1><p class="hsub">'+esc(denied)+'</p></section>';
  else if(live&&!sess)hpMain.innerHTML='<section class="hpg"><div class="htop">'+hpLogo()+'</div>'+skel(5)+'</section>';
  else hpMain.innerHTML=({hari:hpHari,agenda:hpAgenda,laporan:hpW()?hpLaporanW:hpLaporan,tindakan:hpTindakan})[hs.s]();
  hpMain.scrollTop=keep;if(hs.s==="agenda"&&!keep)hpGridScroll();
  if(hs.s==="laporan"){const mon=$("#hpMon",hpMain),mb=mon&&$('[aria-pressed="true"]',mon);if(mon&&mb)mon.scrollLeft=Math.max(0,mb.offsetLeft-(mon.clientWidth-mb.offsetWidth)/2);}
  $("#hpFab").hidden=!owned()||!["hari","agenda"].includes(hs.s)||denied!=="";
  hpDrawer();hpTanyaBar();
  hpOverlay();hpTindAuto();hpScreenIn();hpSyncBarUpdate();
}
let hpSegarAktif=false;
function hpSyncBarUpdate(paksa){
  if(typeof paksa==="boolean")hpSegarAktif=paksa;
  if(!hpRoot)return;
  let bar=$("#hpSyncBar",hpRoot);
  if(!bar){
    bar=document.createElement("div");
    bar.id="hpSyncBar";
    bar.className="hp-sync-bar";
    bar.setAttribute("role","status");
    bar.setAttribute("aria-live","polite");
    bar.hidden=true;
    bar.innerHTML='<span class="hp-spin" aria-hidden="true"></span><span>Menyegarkan data terbaru dari server...</span>';
    if(hpMain&&hpMain.parentNode===hpRoot)hpRoot.insertBefore(bar,hpMain);
    else hpRoot.prepend(bar);
  }
  const syncing=!!(live&&(basi||hpSegarAktif)&&!denied);
  bar.hidden=!syncing;
}
const hpLogo=()=>'<img class="hlogo" src="'+$(".brand img").src+'" alt="UNPRI" width="34" height="29">';
// Lapis yang tampil: puncak tumpukan. Di web, panel kanan yang dibuka dari halaman penuh Lengkapi laporan
// tidak menutup halaman itu: Lengkapi tetap tampil di tengah (kelas "under"), panel di kanan.
const hpUnder=()=>{const top=hpTop();if(!hpW()||!top||HPFULL.includes(top.o))return null;return hs.st.slice(0,-1).reverse().find(x=>x.o==="lengkapi")||null;};
function hpOverlay(){
  const top=hpTop();
  if(typeof sua!=="undefined"&&sua){
    if(sua.ambient){if(!top||top.o!==sua.targetLayar)hpSuaraStop("");}
    else if(top?.o!=="tanya")hpSuaraStop("");
  }
  const full=top&&HPFULL.includes(top.o),under=hpUnder();
  const w=hpW(),side=!!top&&!full,over=w&&side&&hs.s!=="tindakan"&&innerWidth<1180;
  if(!w){if(!side&&!hpSheet.hidden)hpGhost(hpSheet,"sheet");if(!full&&!under&&!hpFull.hidden)hpGhost(hpFull,"full");}
  if(!side)hpSheetBaru();
  hpScrim.hidden=!side||(w&&!over);hpSheet.hidden=!side;hpFull.hidden=!full&&!under;
  hpFull.classList.toggle("cover",!!full&&top.o!=="lengkapi");hpFull.classList.toggle("under",!!under);
  document.body.classList.toggle("hp-lock",!!top&&!w);hpLayout();
  if(!top){hpSheet.innerHTML="";hpFull.innerHTML="";delete hpSheet.dataset.k;delete hpFull.dataset.k;return;}
  if(under){if(hpFull.dataset.k!==under.o+(under.id||""))hpPaint(hpFull,under,true);}
  else if(!full){hpFull.innerHTML="";delete hpFull.dataset.k;}
  if(!hpPaint(full?hpFull:hpSheet,top,full)){hs={...hs,st:hs.st.slice(0,-1)};hpReplace();hpOverlay();}
}
const HPF={buat:()=>hpBuat,pilih:()=>hpPilih,detail:()=>hpDetail,lapor:()=>hpLapor,akun:()=>hpAkun,program:()=>hpProgram,lengkapi:()=>hpLengkapi,cari:()=>hpCari,tanya:()=>hpTanya,pustaka:()=>hpPustaka,ekspor:()=>hpEkspor};
function hpPaint(box,it,full){
  const f=HPF[it.o]?.();if(!f)return false;
  const same=box.dataset.k===it.o+(it.id||""),bs=box.scrollTop,hb=$(".hs-b",box)?.scrollTop||0;
  const skipKeep=!!it._aiForce;if(skipKeep)delete it._aiForce;
  // Isian yang sudah diketik tetap ada saat lapis yang sama digambar ulang (mis. kembali dari panel ke Lengkapi laporan), kecuali saat rekomendasi AI baru diterapkan.
  const keep=same&&!skipKeep?$$("input[name],textarea[name]",box).filter(i=>i.type!=="hidden").map(i=>[i.name,i.type==="checkbox"?i.checked:i.value]):[];
  const r=f(it);if(!r)return false;
  if(box===hpSheet&&!same)hpSheetBaru();
  box.dataset.k=it.o+(it.id||"");
  box.innerHTML=(full?"":'<button type="button" class="hgrabz" aria-label="Tarik untuk mengubah tinggi lembar"><span class="grab"></span></button>')+'<div class="hs-b">'+r.body+(box===hpFull&&hpUnder()?'':'<div class="herr" id="hpErr" role="alert" hidden></div>')+'</div>'+(r.foot?'<div class="hs-f">'+r.foot+'</div>':'');
  if(same){keep.forEach(([n,v])=>{const i=box.querySelector('[name="'+CSS.escape(n)+'"]');if(i){if(i.type==="checkbox")i.checked=v;else i.value=v;}});box.scrollTop=bs;const b=$(".hs-b",box);if(b)b.scrollTop=hb;}
  r.after?.();return true;
}
function hpFail(e){const box=$("#hpErr");const msg=String(e?.message||e||"Terjadi galat.").slice(0,300);if(box&&hpTop()){box.textContent=msg;box.hidden=false;box.scrollIntoView({block:"nearest"});}else snack(msg);}

// ===== hp/02_hariini.js
// Versi HP layar 1 "Hari ini" dan layar 5 "Perlu tindakan". (c) CEDC UNPRI.
const hpReportMonth=()=>{const td=today();return dnum(td)<=5?addMonth(td.slice(0,7),-1):td.slice(0,7);};
const hpCanLapor=a=>related(a)&&a.published&&a.kind==="report"&&!!a.program&&a.status==="scheduled";
function hpTodo(){
  if(!owned()||!recordsLoaded)return {lapor:[],cek:[],prog:[],und:[],n:0,mo:hpReportMonth()};
  const td=today(),mo=hpReportMonth();
  const lapor=mine(a=>hpCanLapor(a)&&a.day<=td).sort((x,y)=>(x.day+x.start).localeCompare(y.day+y.start));
  const cek=[...waiting(),...queue()];
  const prog=progsDue(mo).map(p=>{const r=reportOf(p,mo),rs=rows(p,mo);return {p,rs,k:HPL.lengkap(rs,!!r),pc:HPL.capaian(rs)};}).filter(x=>!x.k.done);
  const und=calDrafts();
  return {lapor,cek,prog,und,mo,n:lapor.length+cek.length+prog.length+und.length};
}
function hpGuests(a){
  const g=(a.guests||[]).length;if(!g)return "";
  return g>=3?(g+1)+" unit":"+"+a.guests.join(", +");
}
function hpMeta(a){
  const bits=[a.location,a.meet==="ready"?"Google Meet":"",hpGuests(a),owned()&&a.unit!==unit&&(a.guests||[]).includes(unit)?"unit Anda diundang":""].filter(Boolean);
  return hpU(a.unit)+(bits.length?' · '+bits.map(esc).join(" · "):"");
}
function hpRow(a,opt={}){
  const can=hpCanLapor(a),ck=a.status==="done"?'<span class="hck ok" aria-label="Terlaksana">'+J.ok+'</span>':can?'<button type="button" class="hab hlap-btn" data-hlapor="'+esc(a.id)+'" aria-label="Lapor: '+esc(a.title)+'">Lapor</button>':'';
  const row='<div class="hev'+(opt.dim?" dim":"")+(a.status==="cancelled"?" x":"")+'" role="button" tabindex="0" data-hopen-a="'+esc(a.id)+'" style="--c:'+cv(a.unit)+'"><span class="tm"><b>'+hm(a.start)+'</b><small>'+hm(a.end)+'</small></span><span class="ln"></span><span class="bd"><b>'+esc(a.title)+'</b><small>'+hpMeta(a)+(a.status==="cancelled"?' · dibatalkan':'')+'</small></span>'+ck+'</div>';
  return can?'<div class="swipe" data-hswipe="'+esc(a.id)+'"><div class="under"><span>'+J.lapor+'Lapor</span></div>'+row+'</div>':row;
}
function hpNowLine(){const n=nowMin();return '<div class="hnow"><span>'+tstr(n).replace(":",".")+'</span></div>';}
function hpDayList(d,list,opt={}){
  if(!list.length)return "";
  const isToday=d===today(),n=nowMin();let h="",placed=!isToday||opt.noNow;
  list.forEach(a=>{if(!placed&&mins(a.start)>n){h+=hpNowLine();placed=true;}h+=hpRow(a,opt);});
  if(!placed)h+=hpNowLine();
  return h;
}
function hpTodoCard(t){
  if(!t.n)return "";
  const k=t.lapor.length+t.cek.length,bits=[k?'<span>'+hpDot("var(--ol)","rg")+k+' kegiatan</span>':"",t.prog.length?'<span>'+hpDot("var(--ol)","rg")+t.prog.length+' program</span>':"",t.und.length?'<span>'+hpDot("var(--s)")+t.und.length+' undangan</span>':""].filter(Boolean).join("");
  return '<button type="button" class="hact" data-hgo="tindakan"><span class="n">'+t.n+'</span><span class="bd"><b>Perlu tindakan</b><small>'+bits+'</small></span>'+J.chr+'</button>';
}
function hpHead(){
  return '<div class="htop">'+hpLogo()+'<span class="sp"></span>'+hpTanyaBtn()+'<button type="button" class="hib" data-hact="cari" aria-label="Cari">'+J.cari+'</button>'+hpPill()+'</div>';
}
function hpHari(){
  const td=today(),tm=add(td,1),who=unit==="ANALIS"?"Semua unit":unit==="CEDC"?"Kepala CEDC":unit;
  const w=hpW();
  let h=(w?'<div class="hwr"><section class="hpg hl">':'<section class="hpg">'+hpHead())+'<h1 class="h1">Hari ini</h1><p class="hsub">'+HARI[dow(td)]+', '+dnum(td)+' '+BULAN[mnum(td)]+' · '+esc(who)+'</p>';
  if(!recordsLoaded)return h+skel(4)+'</section>'+(w?'</div>':'');
  if(!w)h+=hpTodoCard(hpTodo());
  const list=onDay(pub(),td),nx=onDay(pub(),tm).filter(a=>a.status!=="cancelled");
  h+=hpSec("Agenda",list.length+" kegiatan")+(list.length?hpDayList(td,list):'<p class="hnone">Tidak ada kegiatan terbit hari ini'+(off.size?" untuk unit yang dipilih":"")+'.</p>');
  h+=hpSec("Besok",nx.length?fShort(tm):"")+(nx.length?hpDayList(tm,nx,{dim:true}):'<p class="hnone">Belum ada kegiatan besok.</p>');
  const later=pub().filter(a=>a.day>tm&&a.day<=add(td,7)&&a.status!=="cancelled").length;
  if(later)h+='<button type="button" class="hlink" data-hgo="agenda" data-hv="jadwal">'+later+' kegiatan lain dalam sepekan '+J.chr+'</button>';
  if(w)return h+'<p class="hhint">'+J.info+(owned()?'Klik Lapor untuk melapor kegiatan. ':'')+'Klik baris untuk detail.</p></section><aside class="hr">'+hpHariKanan()+'</aside></div>';
  return h+'</section>';
}
// Aturan UI 2: seluruh baris memicu aksi utamanya (atribut sama dengan tombolnya), bukan hanya tombol.
function hpTodoRow(dot,title,sub,btnHtml,attrs,id){
  return '<div class="hpr act'+(id&&hpTop()?.id===id?" sel":"")+'" role="button" tabindex="0" '+(attrs||"")+'>'+dot+'<span class="bd"><b>'+esc(title)+'</b><small>'+sub+'</small></span>'+btnHtml+'</div>';
}
const hpAb=(label,attrs,fill)=>'<button type="button" class="hab'+(fill?" f":"")+'" '+attrs+'>'+label+'</button>';
function hpTindakan(){
  const t=hpTodo(),td=today();
  let h='<section class="hpg'+(hpW()?" wt":"")+'"><button type="button" class="hbk" data-hgo="hari">'+J.back+'<span>Hari ini</span></button><h1 class="h1">Perlu tindakan</h1><p class="hsub">'+(t.n?t.n+' hal menunggu Anda':'Tidak ada yang menunggu')+' · '+esc(unit==="ANALIS"?"CEDC, baca saja":unit)+(hpW()&&t.n?". Pilih baris untuk mengerjakannya di kanan.":"")+'</p>';
  if(!owned())return h+hpEmpty("Mode baca saja","Pilih unit Anda lewat tombol akun di kanan atas.")+'</section>';
  if(!recordsLoaded)return h+skel(4)+'</section>';
  if(!t.n)return h+hpEmpty("Semua beres","Tidak ada kegiatan, laporan, atau undangan yang menunggu unit Anda.")+'</section>';
  if(t.lapor.length)h+=hpSec("Kegiatan belum dilaporkan",t.lapor.length)+t.lapor.map((a,i)=>{
    const late=HPL.dayDiff(a.day,td);
    const remind=late>=3?' · <span class="hp-remind-tag" data-hremind-tag>Pengingat 3 hari</span>':'';
    const sub=(a.day===td?"Hari ini · selesai "+hm(a.end):fShort(a.day))+(late>0?' · <em class="late">lewat '+late+' hari</em>':'')+remind;
    return hpTodoRow(hpDot("var(--ol)","rg"),a.title,sub,hpAb("Lapor",'data-hlapor="'+esc(a.id)+'"',i===0&&late>0),'data-hlapor="'+esc(a.id)+'"',a.id);
  }).join("");
  if(t.cek.length)h+=hpSec("Kegiatan perlu dilengkapi",t.cek.length)+t.cek.map(a=>{
    const sub=!a.published&&a.kind!=="draft"?(a.meet==="failed"?"Google Meet gagal dibuat · belum terbit":"Menyiapkan Google Meet · belum terbit"):(a.kind==="draft"?"Draf":"Dilaporkan, belum terhubung ke program")+" · "+fShort(a.day);
    return hpTodoRow(hpDot("var(--ol)","rg"),a.title,esc(sub),hpAb(a.published?"Hubungkan":"Buka",'data-hopen-a="'+esc(a.id)+'"'),'data-hopen-a="'+esc(a.id)+'"',a.id);
  }).join("");
  if(t.prog.length)h+=hpSec("Program "+BULAN[mnum(t.mo+"-01")]+" belum lengkap",t.prog.length)+t.prog.map(x=>{
    const sub=x.k.filled?x.k.filled+' dari '+x.k.n+' diisi'+(x.pc!==null?' · capaian <em class="pc '+HPL.dotCls(x.pc)+'">'+x.pc+'%</em>':''):'Belum diisi · tenggat 5 '+B3[mnum(addMonth(t.mo,1)+"-01")]+' '+addMonth(t.mo,1).slice(0,4);
    return hpTodoRow(hpDot("","sd "+HPL.dotCls(x.pc)),x.p.name,sub,hpAb(x.k.filled?"Lengkapi":"Isi",'data-hprog="'+esc(x.p.id)+'" data-hmo="'+t.mo+'"'),'data-hprog="'+esc(x.p.id)+'" data-hmo="'+t.mo+'"');
  }).join("");
  if(t.und.length)h+=hpSec("Undangan kalender",t.und.length)+t.und.map(a=>hpTodoRow(hpDot("var(--s)"),a.title,"Tamu luar · "+esc(fShort(a.day))+" "+hm(a.start),hpAb("Catat",'data-hopen-a="'+esc(a.id)+'"'),'data-hopen-a="'+esc(a.id)+'"',a.id)).join("");
  if(live&&unit==="IRU")h+='<button type="button" class="hlink" data-hact="scan">'+J.sync+'Periksa undangan baru</button>';
  return h+'</section>';
}

// ===== hp/03_agenda.js
// Versi HP layar 2 "Agenda": pita minggu dengan titik unit, Daftar/Hari/Minggu/Bulan, saring unit, kolom jam.
// (c) CEDC UNPRI. Memakai lanes() dari 05_kegiatan.js untuk kegiatan bertumpuk.
let HPX=62,hpH0=7;
function hpWeekStrip(d){
  const ws=monStart(d),td=today(),list=pub().filter(a=>a.status!=="cancelled");
  return '<div class="hwk" data-hswipe-nav="7">'+Array.from({length:7},(_,i)=>{
    const x=add(ws,i),us=[...new Set(onDay(list,x).map(a=>a.unit))].slice(0,3);
    return '<button type="button" class="'+(x===d?"on":"")+(x===td?" td":"")+'" data-hday="'+x+'" aria-label="'+fDay(x)+'"><span>'+H3[dow(x)]+'</span><b>'+dnum(x)+'</b><i>'+us.map(u=>hpDot(cv(u))).join("")+'</i></button>';
  }).join("")+'</div>';
}
function hpChips(){
  const all=!off.size;
  return '<div class="hchips"><button type="button" class="hchip'+(all?" on":"")+'" data-hunit="*" aria-pressed="'+all+'">'+(all?J.ok:"")+'Semua unit</button>'+UNITS.map(u=>{const on=!off.has(u)&&!all;return '<button type="button" class="hchip'+(on?" on":"")+'" data-hunit="'+u+'" aria-pressed="'+on+'" title="'+UNAME[u]+'">'+hpDot(cv(u))+u+'</button>';}).join("")+'</div>';
}
function hpAgenda(){
  const {v,d}=hs,ym=d.slice(0,7);HPX=hpW()?66:62;
  if(hpW()){
    let w='<section class="hpg flush wa">'+hpAgendaHead(v,d);
    if(!recordsLoaded)return w+skel(5)+'</section>';
    w+=v==="bulan"?hpMonth(d):v==="jadwal"?hpJadwal(d):hpGrid(v==="hari"?[d]:hpWeekDays(d));
    return w+'</section>';
  }
  let h='<section class="hpg flush"><div class="ah"><button type="button" class="ahm'+(hpMP?" open":"")+'" data-hmp aria-expanded="'+!!hpMP+'" aria-label="Pilih bulan, sekarang '+fMonth(ym)+'">'+fMonth(ym)+J.chd+'</button><span class="sp"></span>'+hpTanyaBtn()+'<button type="button" class="hib" data-hact="cari" aria-label="Cari">'+J.cari+'</button><button type="button" class="htd" data-hday="'+today()+'" aria-label="Ke hari ini">'+dnum(today())+'</button></div>';
  if(hpMP)h+=hpMonthPick(ym);
  h+='<div class="hseg" role="group" aria-label="Tampilan">'+HPV.map(x=>'<button type="button" data-hview="'+x+'" aria-pressed="'+(x===v)+'">'+(x==="jadwal"?"Daftar":x[0].toUpperCase()+x.slice(1))+'</button>').join("")+'</div>';
  if(!recordsLoaded)return h+skel(5)+'</section>';
  if(v!=="bulan")h+=hpWeekStrip(d);
  h+=hpChips();
  if(v==="bulan")h+=hpMonth(d);
  else if(v==="jadwal")h+=hpJadwal(d);
  else h+=hpGrid(v==="hari"?[d]:Array.from({length:7},(_,i)=>add(monStart(d),i)));
  return h+'</section>';
}
function hpBlock(g,narrow){
  const a=g.a,top=(g.s-hpH0*60)/60*HPX,ht=Math.max(22,(g.e-g.s)/60*HPX-4),w=100/g.n;
  const sub=narrow?"":'<span>'+hpTime(a)+(a.location?" · "+esc(a.location):a.meet==="ready"?" · Google Meet":"")+'</span>'+(ht>80&&(a.guests||[]).length?'<em>Tamu: '+esc(a.guests.join(", "))+'</em>':'');
  return '<button type="button" class="hblk'+(narrow?" n":"")+'" data-hopen-a="'+esc(a.id)+'" style="--c:'+cv(a.unit)+';top:'+top+'px;height:'+ht+'px;left:calc('+(g.c*w)+'% + 2px);width:calc('+w+'% - 4px)"><b>'+esc(a.title)+'</b>'+sub+'</button>';
}
function hpGrid(days){
  const td=today(),list=pub().filter(a=>a.status!=="cancelled"),vis=list.filter(a=>days.includes(a.day)),nm=nowMin();
  hpH0=Math.min(7,...vis.map(a=>Math.floor(mins(a.start)/60)));
  const h1=Math.min(24,Math.max(20,...vis.map(a=>Math.ceil(mins(a.end)/60)))),n=days.length>1;
  let h='<div class="hgrid'+(n?" wk":"")+'" id="hgw" data-hswipe-nav="'+(n?7:1)+'">'+(hpW()?hpGridHead(days):"")+'<div class="hgi" style="height:'+((h1-hpH0)*HPX+8)+'px">';
  for(let x=hpH0;x<=h1;x++)h+='<div class="hhr" style="top:'+((x-hpH0)*HPX)+'px"><span>'+String(x).padStart(2,"0")+'.00</span></div>';
  h+='<div class="hcols">'+days.map(d=>{
    const now=d===td&&nm>=hpH0*60&&nm<=h1*60?'<div class="hnl" style="top:'+((nm-hpH0*60)/60*HPX)+'px"></div>':'';
    return '<div class="hcol'+(d===td&&n?" td":"")+'" data-hslot="'+d+'">'+now+lanes(onDay(list,d)).map(g=>hpBlock(g,n&&!hpW())).join("")+'</div>';
  }).join("")+'</div></div></div>';
  if(!vis.length)h+='<p class="hnone c">Tidak ada kegiatan terbit '+(n?"pekan ini":"di hari ini")+(off.size?" untuk unit yang dipilih":"")+'.'+(owned()?' Ketuk jam kosong untuk membuat kegiatan.':'')+'</p>';
  return h;
}
function hpGridScroll(){
  const g=$("#hgw");if(!g)return;
  const cur=hs.v==="minggu"?monStart(hs.d)===monStart(today()):hs.d===today();
  const days=hs.v==="minggu"?hpWeekDays(hs.d):[hs.d];
  const first=Math.min(...pub().filter(a=>days.includes(a.day)&&a.status!=="cancelled").map(a=>mins(a.start)/60));
  const want=cur?nowMin()/60-1.5:8;
  g.scrollTop=Math.max(0,(Math.min(want,Number.isFinite(first)?first-.5:want)-hpH0)*HPX);
}
function hpMonth(d){
  const ym=d.slice(0,7),start=monStart(ym+"-01"),td=today(),list=pub().filter(a=>a.status!=="cancelled");
  let h='<div class="hmg" data-hswipe-nav="30"><div class="hmh">'+["S","S","R","K","J","S","M"].map(x=>'<span>'+x+'</span>').join("")+'</div><div class="hmb">';
  for(let i=0;i<42;i++){
    const x=add(start,i);if(i===35&&x.slice(0,7)!==ym)break;const ev=onDay(list,x);
    h+='<button type="button" class="'+[x.slice(0,7)!==ym?"o":"",x===td?"td":"",x===d?"sel":""].join(" ").trim()+'" data-hday-v="'+x+'" aria-label="'+fDay(x)+(ev.length?", "+ev.length+" kegiatan":"")+'"><b>'+dnum(x)+'</b>'+ev.slice(0,3).map(a=>'<i style="--c:'+cv(a.unit)+'">'+esc(a.title)+'</i>').join("")+(ev.length>3?'<small>+'+(ev.length-3)+'</small>':'')+'</button>';
  }
  const mon=list.filter(a=>a.day.slice(0,7)===ym).length;
  return h+'</div></div><p class="hnone c">'+(mon?mon+" kegiatan terbit di "+fMonth(ym)+". Ketuk tanggal untuk melihat harinya.":"Belum ada kegiatan terbit di "+fMonth(ym)+".")+'</p>';
}
function hpJadwal(d){
  const list=pub().filter(a=>a.day>=d&&a.day<=add(d,30)),days=[...new Set(list.map(a=>a.day))].sort();
  const minD=add(d,-30),past=pub().filter(a=>a.day<d&&a.day>=minD&&a.status!=="cancelled").sort((x,y)=>(y.day+y.start).localeCompare(x.day+x.start));
  const pastDays=[...new Set(past.map(a=>a.day))].sort((x,y)=>y.localeCompare(x)),belum=past.filter(hpCanLapor).length;
  const foldLbl=belum?"Sudah lewat ("+past.length+" · "+belum+" belum dilaporkan)":"Sudah lewat, 30 hari terakhir ("+past.length+")";
  const fold=past.length?'<details class="hfold"><summary>'+foldLbl+'</summary><div class="hfold-b">'+pastDays.map(x=>{
    const items=onDay(past,x),late=HPL.dayDiff(x,today()),adaBelum=items.some(hpCanLapor);
    return hpSec(fShort(x)+(late>0&&adaBelum?" · lewat "+late+" hari":""),items.length+" kegiatan")+hpDayList(x,items,{noNow:true});
  }).join("")+'</div></details>':"";
  if(!days.length)return '<div class="hpad">'+fold+hpEmpty("Tidak ada kegiatan","Belum ada kegiatan terbit 30 hari mulai "+fShort(d)+".")+'</div>';
  return '<div class="hpad">'+fold+days.map(x=>hpSec(x===today()?"Hari ini · "+fShort(x):x===add(today(),1)?"Besok · "+fShort(x):fShort(x),onDay(list,x).length+" kegiatan")+hpDayList(x,onDay(list,x),{noNow:x!==today()})).join("")+'</div>';
}
// Pemilih bulan (masukan Ilman 8 Des): ketuk judul bulan membuka kisi 12 bulan dengan pindah tahun,
// seperti Google Calendar. Tampilan (Daftar/Hari/Minggu/Bulan) tidak berubah.
let hpMP=0;
function hpMonthPick(ym){
  const y=hpMP,cur=today().slice(0,7);
  return '<div class="hmp" role="group" aria-label="Pilih bulan"><div class="hmpy"><button type="button" class="hib" data-hmpy="-1" aria-label="Tahun sebelumnya">'+J.chl+'</button><b>'+y+'</b><button type="button" class="hib" data-hmpy="1" aria-label="Tahun berikutnya">'+J.chr+'</button></div><div class="hmpg">'+
    BULAN.slice(0,12).map((b,i)=>{const k=y+"-"+String(i+1).padStart(2,"0");return '<button type="button" class="'+(k===ym?"on":"")+(k===cur?" td":"")+'" data-hmpm="'+k+'" aria-pressed="'+(k===ym)+'">'+esc(b.slice(0,3))+'</button>';}).join("")+'</div></div>';
}
function hpMonthGo(k){const cur=today().slice(0,7);hpMP=0;hs={...hs,d:k===cur?today():k+"-01"};hpReplace();hpLastS="";hpRender();}
// Geser tanggal: n=30 berarti satu bulan, selain itu n hari.
// Posisi gulir halaman dan kolom jam dipertahankan agar geser tanggal tidak melompat ke atas.
function hpShift(k,n){
  const nd=n===30?addMonth(hs.d.slice(0,7),k)+"-01":add(hs.d,k*n),gs=$("#hgw")?.scrollTop;
  hs={...hs,d:nd};hpReplace();hpRender();
  const g=$("#hgw");if(g&&gs!=null)g.scrollTop=gs;
}

// ===== hp/04_buat.js
// Versi HP layar 3 "Buat kegiatan" (lembar bawah) dan 3b "Pilih program". (c) CEDC UNPRI.
// Kegiatan baru bawaan "Agenda saja"; bila "Dilaporkan", program boleh dipilih sekarang atau nanti.
let hdraft={};
function hpNewDraft(x){
  const d=x?.day||(hs.s==="agenda"?hs.d:today()),s=x?.start||"09:00";
  hdraft={title:"",day:d<today()?today():d,start:s,end:x?.end||tstr(Math.min(mins(s)+60,23*60+30)),location:"",notes:"",guests:[],wantMeet:false,lapor:false,program:""};
}
const hpFl=(label,inner,cls="")=>'<label class="fl '+cls+'"><span class="lb">'+label+'</span>'+inner+'</label>';
function hpBentrokHtml(){
  const f=hdraft;if(!/^\d{4}-\d{2}-\d{2}$/.test(f.day)||!f.start||!f.end||f.end<=f.start)return "";
  const b=HPL.bentrok(pubAll().filter(x=>x.id!==f.editId),f.day,f.start,f.end);if(!b.length)return "";
  const x=b[0];return '<div class="hwarn">'+J.warn+'<span><b>Bentrok '+x.menit+' menit</b> dengan '+esc(x.a.title)+' ('+x.a.unit+')'+(b.length>1?' dan '+(b.length-1)+' kegiatan lain':'')+'. Tetap bisa diterbitkan.</span></div>';
}
function hpBuat(){
  if(!owned())return null;
  const f=hdraft,timeBad=f.end<=f.start;
  const tamu=tamuDari(unit),semua=tamu.every(u=>f.guests.includes(u));
  const guests=tamu.map(u=>{const on=f.guests.includes(u);return '<button type="button" class="hchip g'+(on?" on":"")+'" data-hguest="'+u+'" aria-pressed="'+on+'" title="'+UNAME[u]+'">'+hpDot(cv(u))+u+'</button>';}).join("")+'<button type="button" class="hchip g all'+(semua?" on":"")+'" data-hguest="*" aria-pressed="'+semua+'">'+(semua?"Batalkan semua":"Undang semua unit")+'</button>';
  const p=prg(f.program);
  let b='<div class="hctx">'+hpDot(cv(unit))+hpU(unit)+'<span> · '+(f.editId?"Ubah kegiatan":"Kegiatan baru")+'</span><button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button></div><form id="hpForm" data-hform="buat" autocomplete="off">';
  b+=hpFl("Judul kegiatan",'<input name="title" maxlength="100" required value="'+esc(f.title)+'" placeholder="Misalnya Sosialisasi Job Fair">',"big");
  b+='<div class="hrow2">'+hpFl("Tanggal",'<span class="v" data-hshow="day">'+esc(f.day?fShort(f.day)+" "+f.day.slice(0,4):"Pilih")+'</span><input class="ov" type="date" name="day" required value="'+esc(f.day)+'" aria-label="Tanggal">')+
    '<div class="fl"><span class="lb">Waktu (WIB)</span><span class="tv"><label><span class="v" data-hshow="start">'+hm(f.start)+'</span><input class="ov" type="time" name="start" step="900" required value="'+esc(f.start)+'" aria-label="Jam mulai"></label>–<label><span class="v" data-hshow="end">'+hm(f.end)+'</span><input class="ov" type="time" name="end" step="900" required value="'+esc(f.end)+'" aria-label="Jam selesai"></label></span></div></div>';
  b+='<p class="herr-in" id="hpTimeErr"'+(timeBad?"":" hidden")+'>Jam selesai harus setelah jam mulai.</p>';
  b+=hpFl("Lokasi (opsional)",'<input name="location" maxlength="150" value="'+esc(f.location)+'" placeholder="Tambah lokasi">');
  b+='<div id="hpBentrok">'+hpBentrokHtml()+'</div>';
  b+='<div class="hlbl">Unit tamu diundang</div><div class="hchips wrap">'+guests+'</div><p class="hhint" id="hpGuestHint">'+(f.guests.length?"PIC "+esc(f.guests.join(", "))+" menerima email undangan saat terbit.":"Tidak ada unit yang diundang.")+'</p>';
  if(!f.editId)b+='<label class="htog"><span>Buat tautan Google Meet</span><input type="checkbox" name="wantMeet"'+(f.wantMeet?" checked":"")+'><i aria-hidden="true"></i></label>';
  if(!f.editId)b+='<div class="hlbl">Masuk laporan program?</div><div class="seg2"><button type="button" data-hlaporseg="1" aria-pressed="'+f.lapor+'">'+(f.lapor?J.ok:"")+'Dilaporkan</button><button type="button" data-hlaporseg="0" aria-pressed="'+!f.lapor+'">'+(!f.lapor?J.ok:"")+'Agenda saja</button></div>';
  if(f.lapor&&!f.editId)b+='<button type="button" class="fl pick" data-hact="pilih"><span class="lb">Program</span><span class="v'+(p?"":" ph")+'">'+esc(p?p.name:"Pilih program (bisa nanti)")+'</span>'+J.chd+'</button>';
  b+=hpFl("Catatan (opsional)",'<textarea name="notes" maxlength="1000" rows="2" placeholder="Tulis catatan singkat">'+esc(f.notes)+'</textarea>');
  b+='</form>';
  if(f.editId)b+='<p class="hhint">'+J.info+'Perubahan jadwal, tempat, atau tamu ikut diperbarui di Master Agenda; PIC unit yang diundang menerima pembaruan.</p>';
  return {body:b,foot:hpBig(f.editId?"Simpan perubahan":f.guests.length?"Terbitkan dan undang":"Terbitkan",'data-hsubmit="buat"')};
}
function hpBuatSync(form){
  const d=new FormData(form);
  Object.assign(hdraft,{title:d.get("title")||"",day:d.get("day")||"",start:d.get("start")||"",end:d.get("end")||"",location:d.get("location")||"",notes:d.get("notes")||"",wantMeet:d.has("wantMeet")});
  $$("[data-hshow]",form).forEach(s=>{const k=s.dataset.hshow,v=hdraft[k];s.textContent=k==="day"?(v?fShort(v)+" "+v.slice(0,4):"Pilih"):hm(v);});
  $("#hpTimeErr").hidden=!(hdraft.start&&hdraft.end&&hdraft.end<=hdraft.start);
  $("#hpBentrok").innerHTML=hpBentrokHtml();
}
function hpProgCards(sel,attr){
  return programs().map(p=>{
    const n=p.indicators.length,auto=p.indicators.filter(i=>i.method==="COUNT"||i.method==="SUM").length,on=p.id===sel;
    return '<button type="button" class="hrad'+(on?" on":"")+'" '+attr+'="'+esc(p.id)+'" role="radio" aria-checked="'+on+'"><span class="o"></span><span><b>'+esc(p.name)+'</b><small>'+(n?n+" indikator"+(auto?" · "+auto+" diisi dari hasil kegiatan":""):"Belum ada indikator")+'</small></span></button>';
  }).join("");
}
function hpSaran(title){const s=HPL.mirip(title,programs());return s?'<div class="hsug"><b>Saran:</b> judul kegiatan mirip program '+esc(s.name)+'.</div>':"";}
function hpPilih(top){
  if(!owned())return null;
  if(top.sel===undefined)top.sel=hdraft.program||HPL.mirip(hdraft.title,programs())?.id||"";
  const ps=programs();
  let b='<button type="button" class="hbk s" data-hclose>'+J.back+'<span>'+esc(hdraft.title.trim()||"Kegiatan baru")+'</span></button><h2 class="h2">Pilih program</h2>'+hpSaran(hdraft.title);
  b+=ps.length?'<div role="radiogroup" aria-label="Program">'+hpProgCards(top.sel,"data-hpick")+'</div>':'<p class="hhint">Unit '+esc(unit)+' belum punya program. Buat program baru di bawah ini.</p>';
  b+='<button type="button" class="hnew" data-hact="program-baru">'+J.plus+'<span><b>Program baru</b><small>Buka formulir Program baru. Setelah disimpan, Anda kembali ke kegiatan ini dengan program baru sudah terpilih.</small></span></button>';
  b+='<button type="button" class="hlink m" data-hact="pilih-nanti">Belum tahu? Pilih nanti dari detail kegiatan</button>';
  return {body:b,foot:hpBig("Pilih",'data-hact="pilih-ok"'+(top.sel?"":" disabled"))};
}
// Terbitkan kegiatan baru; bila "Dilaporkan", langsung bertanda laporan (dengan atau tanpa program).
async function hpPublish(){
  const f={...hdraft};
  if(!f.title.trim())throw new Error("Isi judul kegiatan.");
  if(f.end<=f.start)throw new Error("Jam selesai harus setelah jam mulai (WIB).");
  if(f.editId)return hpSimpanUbah(f);
  const a=await publishNew(f);
  hdraft={};tnyCatatKegiatan(a,"terbit");
  hpBack(hs.st.length,()=>{hpGo({s:"agenda",v:hs.v==="bulan"?"hari":hs.v,d:a.day});});
  if(a.meet==="pending")finishLater(a);
  else snack(live?"Agenda terbit di Master Agenda CEDC UNPRI."+(a.guests.length?" Undangan email dikirim ke PIC unit.":""):"Simulasi: agenda terbit.");
}
// 18 Des: simpan perubahan kegiatan yang sudah ada (dibuka Tanya CEDC lewat alat ubah_kegiatan). Master Agenda ikut diperbarui server.
async function hpSimpanUbah(f){
  const a=act(f.editId);if(!related(a)||a.status!=="scheduled")throw new Error("Kegiatan ini tidak bisa diubah dari akun atau unit ini.");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(f.day))throw new Error("Pilih tanggal kegiatan.");
  const baru={...a,title:f.title.trim().slice(0,120),day:f.day,start:f.start,end:f.end,location:f.location.trim().slice(0,150),notes:f.notes.trim().slice(0,1000),guests:f.guests.filter(u=>tamuDari(a.unit).includes(u))};
  await persist("activity",baru);Object.assign(a,baru);save();hdraft={};tnyCatatKegiatan(a,"diubah");
  hpBack(hs.st.length,()=>{hpGo({s:"agenda",v:hs.v==="bulan"?"hari":hs.v,d:a.day});});
  snack(live?"Perubahan tersimpan. Master Agenda diperbarui.":"Simulasi: perubahan tersimpan.");
}

// ===== hp/05_laporan.js
// Versi HP layar 4 "Laporan" dan layar 7 "Lengkapi laporan program". (c) CEDC UNPRI.
// Dot = capaian (hijau/kuning/merah, cincin abu belum diisi); label kanan = kelengkapan (netral).
function hpProgStat(p,mo){
  const r=reportOf(p,mo),rs=rows(p,mo),k=HPL.lengkap(rs,!!r),pc=HPL.capaian(rs);
  const acts=db.activities.filter(a=>a.program===p.id&&a.published&&a.status!=="cancelled"&&(a.day.slice(0,7)===mo||(a.actual||"").slice(0,7)===mo)).length;
  return {r,rs,k,pc,acts};
}
function hpRing(n,t){
  const C=2*Math.PI*26,v=t?n/t:0;
  return '<svg class="hring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26"/>'+(v?'<circle class="v" cx="32" cy="32" r="26" stroke-dasharray="'+(v*C).toFixed(1)+' '+C.toFixed(1)+'"/>':'')+'<text x="32" y="37">'+n+'/'+t+'</text></svg>';
}
const HP_EKSPOR_UNITS=["CARU","IRU","IIU","LAU","TEU","QAU"];
function hpEksporMulti(){
  const opts=[...(unitSel?.options||[])].map(o=>o.value);
  return isAdmin()||unit==="ANALIS"||unit==="CEDC"||opts.includes("ANALIS")||opts.filter(u=>HP_EKSPOR_UNITS.includes(u)).length>1;
}
function hpEksporBtn(){
  if(!recordsLoaded||denied)return "";
  return '<button type="button" class="hab heks-btn" data-hact="ekspor-buka">'+J.dl+'Unduh laporan</button>';
}
function hpEkspor(top){
  const mo=top.m||hs.m,multi=hpEksporMulti();
  const defUnit=HP_EKSPOR_UNITS.includes(unit)?unit:"CARU";
  const sel=multi?(top.eksporUnit||defUnit):defUnit;
  if(multi&&!top.eksporUnit)top.eksporUnit=sel;
  const isAll=sel==="ALL",busy=top.eksporBusy||"",res=top.eksporResult||null;
  const curKey=sel+"|"+mo;
  if(top.ringkasanKey&&top.ringkasanKey!==curKey){
    top.ringkasanEksekutif="";top.ringkasanBusy=false;top.ringkasanStatus="";top.ringkasanCadangan=false;top.ringkasanCatatan="";top.ringkasanErr="";
  }
  top.ringkasanKey=curKey;
  if(top.ringkasanEksekutif===undefined)top.ringkasanEksekutif="";
  const aiBusy=!!top.ringkasanBusy,aiText=String(top.ringkasanEksekutif||"");
  const aiDisabled=isAll||!!busy||aiBusy;
  let b='<div class="heks-wrap"><div class="hctx"><span>Laporan bulanan</span><button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button></div>';
  b+='<h2 class="h2">Unduh laporan bulanan</h2><p class="hsub heks-sub">Periode '+esc(fMonth(mo))+'</p>';
  if(multi){
    b+='<label class="fl heks-fl"><span class="lb">Unit laporan</span><select data-heks-unit aria-label="Pilih unit laporan"'+((busy||aiBusy?" disabled":""))+'>'+
      HP_EKSPOR_UNITS.map(u=>'<option value="'+u+'"'+(sel===u?" selected":"")+'>'+u+' ('+esc(UNAME[u]||u)+')</option>').join("")+
      '<option value="ALL"'+(isAll?" selected":"")+'>Semua unit (khusus Excel)</option></select></label>';
  }else{
    b+='<div class="heks-unit-ro"><span class="lb">Unit laporan</span><div class="heks-unit-badge">'+hpDot(cv(sel))+'<b>'+esc(sel)+'</b><small>'+esc(UNAME[sel]||"")+'</small></div></div>';
  }
  if(isAll){
    b+='<div class="hwarn hsoft heks-note">'+J.info+'<span><b>PDF dibuat per unit agar cepat.</b> Pilih satu unit di atas untuk mengunduh PDF, atau langsung unduh Excel untuk rekap semua unit.</span></div>';
  }
  b+='<div class="heks-ai-box'+(isAll?" is-dim":"")+'" data-heks-ai-box>'+
    '<div class="heks-ai-head"><div class="heks-ai-title"><b>Ringkasan eksekutif PDF <span class="hopt">(opsional)</span></b><small>Tampil di bagian atas PDF dan dapat Anda sunting sebelum mengunduh.</small></div>'+
    '<button type="button" class="hab heks-ai-btn'+(aiBusy?" is-busy":"")+'" data-hact="ekspor-ai-ringkas"'+(aiDisabled?" disabled":"")+(aiBusy?' aria-busy="true"':"")+'>'+(aiBusy?'<span class="hp-spin" aria-hidden="true"></span><span>Menyusun ringkasan...</span>':J.tanya+'<span>Buat draf dengan AI</span>')+'</button></div>'+
    '<textarea class="hta heks-ai-ta" data-heks-ringkas maxlength="1200" rows="4" placeholder="Tulis atau klik Buat draf dengan AI untuk menyusun ringkasan capaian bulan ini (opsional)."'+(isAll||aiBusy?" disabled":"")+'>'+esc(aiText)+'</textarea>'+
    '<div class="heks-ai-meta">'+
    (top.ringkasanStatus?'<span class="hlab heks-ai-badge'+(top.ringkasanCadangan?" cad":"")+'" data-heks-ai-status>'+esc(top.ringkasanStatus)+'</span>':"")+
    '<span class="heks-ai-count" data-heks-ai-count>'+aiText.length+'/1200</span></div>'+
    (top.ringkasanCatatan?'<p class="heks-ai-cat" data-heks-ai-cat>'+esc(top.ringkasanCatatan)+'</p>':"")+
    (top.ringkasanErr?'<p class="heks-ai-err" data-heks-ai-err role="alert">'+esc(top.ringkasanErr)+'</p>':"")+
    '<p class="heks-ai-note">'+(isAll?"Pilih satu unit pada kolom di atas untuk membuat ringkasan eksekutif PDF. ":"")+'Ringkasan hanya masuk ke PDF dan tidak masuk ke Excel.</p></div>';
  const pdfDisabled=!!busy||isAll||aiBusy,xlsxDisabled=!!busy||aiBusy;
  b+='<div class="heks-cards">';
  b+='<div class="heks-card'+(isAll?" is-dim":"")+'"><div class="heks-card-head"><span class="heks-ico pdf" aria-hidden="true">'+J.doc+'</span><div class="bd"><b>PDF Laporan Bulanan</b><small>Capaian indikator + arti, daftar kegiatan, maks 2 foto, tautan Drive, dan lampiran peserta eksternal. Dibuat per unit agar cepat.</small></div></div>'+
    '<button type="button" class="hab f heks-act'+(busy==="pdf"?" is-busy":"")+'" data-hact="ekspor-pdf"'+(pdfDisabled?" disabled":"")+(busy==="pdf"?' aria-busy="true"':"")+'>'+(busy==="pdf"?'<span class="hp-spin" aria-hidden="true"></span><span>Menyiapkan PDF...</span>':J.dl+'Unduh PDF Laporan Bulanan')+'</button>'+
    (isAll?'<p class="heks-guide">Pilih satu unit pada kolom di atas agar tombol PDF aktif.</p>':"")+'</div>';
  b+='<div class="heks-card"><div class="heks-card-head"><span class="heks-ico xlsx" aria-hidden="true">'+J.grid+'</span><div class="bd"><b>Excel Rekap (.xlsx)</b><small>3 lembar: Ringkasan, Per Kegiatan, dan Per Indikator. Tanpa nama pribadi peserta.</small></div></div>'+
    '<button type="button" class="hab heks-act heks-act-xlsx'+(busy==="xlsx"?" is-busy":"")+'" data-hact="ekspor-xlsx"'+(xlsxDisabled?" disabled":"")+(busy==="xlsx"?' aria-busy="true"':"")+'>'+(busy==="xlsx"?'<span class="hp-spin" aria-hidden="true"></span><span>Menyiapkan Excel...</span>':J.dl+'Unduh Excel Rekap (.xlsx)')+'</button></div>';
  b+='</div>';
  if(res){
    const st=res.stats&&typeof res.stats==="object"?res.stats:null;
    const drive=hpSafeDriveUrl(res.driveUrl);
    const statItems=st?[["Program",st.programs],["Indikator",st.indicators],["Kegiatan",st.activities],["Peserta eksternal",st.participants]].filter(([,v])=>v!==undefined&&v!==null&&v!==""):[];
    b+='<div class="heks-res" data-heks-result><div class="heks-res-top"><span class="hlab ok">'+J.ok+'Berhasil diunduh</span><span class="heks-fmt">'+(res.format==="xlsx"?"Excel":"PDF")+'</span></div>'+
      '<b class="heks-fname">'+esc(res.fileName||"laporan-cedc")+'</b>'+
      (statItems.length?'<div class="heks-stats">'+statItems.map(([lbl,val])=>'<div class="heks-stat"><b>'+esc(fmt(val))+'</b><small>'+esc(lbl)+'</small></div>').join("")+'</div>':"")+
      (drive?'<a class="hab heks-drive" href="'+esc(drive)+'" target="_blank" rel="noopener">'+(res.format==="xlsx"?"Buka salinan di Drive":"Buka salinan PDF di Drive")+'</a>':"")+
      '</div>';
  }
  return {body:b+'</div>',foot:""};
}
function hpPustakaBtn(){
  if(!recordsLoaded||!isAdmin())return "";
  const pending=(Array.isArray(db.usulan)?db.usulan:[]).filter(u=>u.status==="pending").length;
  return '<button type="button" class="hab hpustaka-btn" data-hact="pustaka-kelola">Kelola pustaka isian'+(pending?' <span class="hpustaka-bdg">'+pending+'</span>':"")+'</button>';
}
function hpLaporan(){
  const mo=hs.m,cur=today().slice(0,7),ps=progsDue(mo),all=unit==="ANALIS";
  let h='<section class="hpg"><div class="htop"><span class="sp"></span>'+hpTanyaBtn()+'<button type="button" class="hib" data-hact="cari" aria-label="Cari">'+J.cari+'</button>'+hpPill()+'</div><h1 class="h1">Laporan</h1><p class="hsub">Program bulanan '+(all?"CEDC, semua unit":"unit "+esc(unit))+'</p>';
  const months=Array.from({length:7},(_,i)=>addMonth(cur,i-5));if(!months.includes(mo))months.unshift(mo);
  h+='<div class="hmon" id="hpMon">'+months.map(x=>'<button type="button" data-hmonth="'+x+'" aria-pressed="'+(x===mo)+'">'+(x===mo?fMonth(x):B3[+x.slice(5,7)-1]+(x.slice(0,4)!==cur.slice(0,4)?" "+x.slice(2,4):""))+'</button>').join("")+'</div>';
  if(!recordsLoaded||(live&&!cloudReady&&cloudMsg.startsWith("Memuat")))return h+skel(5)+'</section>';
  const pBtn=hpPustakaBtn(),eBtn=hpEksporBtn();
  if(pBtn||eBtn)h+='<div class="hpustaka-bar">'+eBtn+pBtn+'</div>';
  if(programs().length&&!ps.length)return h+hpEmpty("Tidak ada program wajib lapor","Program unit ini tidak dijadwalkan "+fMonth(mo)+" dan belum punya kegiatan terhubung.")+jadwalOff(mo)+'</section>';
  if(!ps.length)return h+hpEmpty("Belum ada program",owned()?"Buat program lewat tombol di bawah. Program tidak perlu punya agenda.":"Belum ada program terdaftar.")+(owned()?'<button type="button" class="hlink" data-hact="program-baru">'+J.plus+'Program baru</button>':'')+'</section>';
  const st=ps.map(p=>({p,...hpProgStat(p,mo)})),done=st.filter(x=>x.r).length,miss=st.filter(x=>!x.k.done).length,dl=addMonth(mo,1)+"-05";
  h+='<div class="hrc">'+hpRing(done,ps.length)+'<div><b>'+done+' dari '+ps.length+' terlapor</b><small>Tenggat '+dnum(dl)+' '+B3[mnum(dl)]+' '+dl.slice(0,4)+(dl<today()&&miss?' · <em class="late">lewat</em>':'')+'</small><small>'+(miss?miss+" program masih perlu diisi":"Semua program lengkap")+'</small></div></div>';
  h+=hpSec("Program","Dot = capaian");
  h+=st.map(x=>{
    const sub=x.pc!==null?'Capaian <em class="pc '+HPL.dotCls(x.pc)+'">'+x.pc+'%</em>':(x.r?"Belum ada angka capaian":"Belum diisi");
    return '<button type="button" class="hpr" data-hprog="'+esc(x.p.id)+'" data-hmo="'+mo+'">'+hpDot("","sd "+HPL.dotCls(x.pc))+'<span class="bd"><b>'+esc(x.p.name)+'</b><small>'+(all?hpU(x.p.unit)+' · ':'')+sub+' · '+(x.acts?x.acts+" kegiatan":"belum ada kegiatan")+'</small></span><span class="hlab">'+x.k.label+'</span></button>';
  }).join("");
  h+=jadwalOff(mo);
  if(owned())h+='<button type="button" class="hlink" data-hact="program-baru">'+J.plus+'Program baru</button>';
  if(cloudMsg&&!cloudMsg.startsWith("Tersimpan")&&live)h+='<p class="hhint">'+esc(cloudMsg)+'</p>';
  return h+'</section>';
}
function hpIndCard(i,r,can,idx=0){
  const CI=globalThis.CEDC_INDIKATOR,KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const indId=i.id||i.indicator_id||"",unik=CI?.infoUnik?CI.infoUnik(indId):"";
  const isUnik=!!(CI?.otomatisUnik?.(indId));
  const auto=(CI?.otomatis?CI.otomatis(i.method,indId):(i.method==="COUNT"||i.method==="SUM"))||isUnik,pc=HPL.pctOf(i);
  const isUtama=CI?.utama?CI.utama(idx):Number(idx)===0;
  const def=String(i.definition||"").trim();
  const labelCara=isUnik?(indId==="CARU-P03-i2"?"Dihitung otomatis dari fakultas sasaran":"Dihitung otomatis dari peserta eksternal"):(CI?.labelMetode?CI.labelMetode(i.method):({COUNT:"Dihitung otomatis dari jumlah kegiatan",SUM:"Dijumlah dari laporan kegiatan",MANUAL:"Diisi sendiri tiap bulan",STAGE:"Tahapan pekerjaan"}[i.method]||i.method));
  const contoh=CI?.contohIndikator?CI.contohIndikator(i):(i.method==="STAGE"?"Misalnya: Draf -> Review -> Disahkan":"");
  const autoDetail=auto?(i.eligible?" ("+i.eligible+" kegiatan terlaksana"+(!isUnik&&i.method==="SUM"&&i.have<i.eligible?", "+i.have+" sudah berangka":"")+" bulan ini)":" (belum ada kegiatan terlaksana bulan ini)"):"";
  const srcIcon=auto?J.sync:i.method==="STAGE"?J.flag:J.pen;
  const src=srcIcon+"<span>"+esc(labelCara)+(auto?esc(autoDetail):"")+' · Satuan: '+esc(i.measure)+'</span>';
  let h='<div class="hic" data-hind="'+esc(i.id)+'" data-target="'+esc(i.target??"")+'" data-auto="'+(auto?esc(i.actual??""):"")+'"><div class="h">'+hpDot("","sd "+(i.method==="STAGE"?(i.stage?"ok":"none"):HPL.dotCls(pc)))+'<div class="bd"><div class="ht"><b>'+esc(i.name)+'</b>'+(isUtama?'<span class="hutama">Utama</span>':"")+'</div>'+(def?'<p class="harti">'+esc(def)+'</p>':"")+'<small class="hcara'+(auto?" auto":"")+'">'+src+'</small>'+(unik?'<p class="hunik">'+J.info+'<span>'+esc(unik)+'</span></p>':"")+'</div></div>';
  if(i.method==="STAGE")return h+'<div class="vv one"><label><span>Tahap bulan ini</span><input name="stage-'+esc(i.id)+'" maxlength="180" value="'+esc(i.stage)+'" placeholder="'+esc(contoh||"Misalnya: Draf -> Review -> Disahkan")+'"'+(can?"":" readonly")+'></label></div></div>';
  const pcTxt=pc!==null?' · <em class="pc '+HPL.dotCls(pc)+'">'+pc+'%</em>':'';
  const contohNum=contoh.replace(/^Misalnya:\s*/i,"mis. ");
  h+='<div class="vv"><label><span>Target</span><input name="target-'+esc(i.id)+'" type="number" min="0" step="any" inputmode="decimal" value="'+esc(i.target??"")+'" placeholder="Target"'+(can?"":" readonly")+'></label>';
  h+='<label><span>Realisasi<i class="hpc">'+pcTxt+'</i></span>'+(auto?'<input class="ro" readonly value="'+(i.actual===null?"":esc(fmt(i.actual)))+'" placeholder="otomatis" title="Terkunci: dihitung otomatis dari kegiatan terlaksana">':'<input name="actual-'+esc(i.id)+'" type="number" min="0" step="any" inputmode="decimal" value="'+esc(i.actual??"")+'" placeholder="'+esc(contohNum||"Isi angka")+'"'+(can?"":" readonly")+'>')+'</label></div>';
  if(auto){
    const lockMsg=isUnik?(indId==="CARU-P03-i2"?"Terkunci otomatis. Dihitung dari fakultas sasaran unik pada kegiatan Terlaksana bulan ini.":"Terkunci otomatis. Dihitung dari instansi peserta eksternal unik pada kegiatan Terlaksana bulan ini."):(i.method==="COUNT"?"Terkunci otomatis. Angka bertambah 1 tiap kegiatan dilaporkan Terlaksana.":"Terkunci otomatis. Angka dijumlah dari isian tiap Lapor kegiatan.");
    h+='<p class="hlock">'+esc(lockMsg)+'</p>';
  }
  if(isUnik&&Array.isArray(i.unikItems)&&i.unikItems.length){
    const items=i.unikItems.map(v=>{const fn=indId==="CARU-P03-i2"?KJ?.namaFakultas?.(v):"";return fn?v+" ("+fn+")":v;});
    h+='<div class="hunik-list"><b>Terhitung bulan ini ('+i.unikItems.length+'):</b><ul>'+items.map(v=>'<li>'+esc(v)+'</li>').join("")+'</ul></div>';
  }
  if(auto&&!i.eligible&&can)h+='<label class="hzero"><input type="checkbox" name="zero-'+esc(i.id)+'"'+(r?.values?.[i.id]?.noActivity?" checked":"")+'> Belum ada kegiatan terlaksana bulan ini; konfirmasi 0</label>';
  return h+'</div>';
}
function hpLengkapi(top){
  const p=prg(top.id),mo=top.m||hs.m;if(!p)return null;
  const x=hpProgStat(p,mo),can=owned()&&p.unit===unit,from=hs.s==="tindakan"?"Perlu tindakan":"Laporan";
  if(can&&typeof hpDrafLaporanTerapkan==="function")hpDrafLaporanTerapkan(top,p,mo,x.r);
  const repDraft=can&&top._repDraft?.inputs?top._repDraft.inputs:null;
  const CI=globalThis.CEDC_INDIKATOR;
  const rEff=repDraft?{...(x.r||{}),notes:repDraft.notes!==undefined?String(repDraft.notes):x.r?.notes,values:{...(x.r?.values||{})}}:x.r;
  const rsEff=repDraft?x.rs.map(i=>{
    const out={...i},id=i.id||i.indicator_id||"";
    const isAuto=!!(CI?.otomatis?CI.otomatis(i.method,id):(i.method==="COUNT"||i.method==="SUM"))||!!(CI?.otomatisUnik?.(id));
    if(repDraft["target-"+i.id]!==undefined)out.target=repDraft["target-"+i.id]===""?null:repDraft["target-"+i.id];
    if(repDraft["actual-"+i.id]!==undefined&&!isAuto&&i.method!=="STAGE")out.actual=repDraft["actual-"+i.id]===""?null:repDraft["actual-"+i.id];
    if(repDraft["stage-"+i.id]!==undefined&&i.method==="STAGE")out.stage=String(repDraft["stage-"+i.id]);
    if(repDraft["zero-"+i.id]!==undefined)rEff.values[i.id]={...(rEff.values[i.id]||{}),noActivity:!!repDraft["zero-"+i.id]};
    return out;
  }):x.rs;
  const aiBar=typeof hpAiFormBar==="function"?hpAiFormBar("lengkapi",{can}):hpTanyaBtn();
  let b='<div class="hleng-top"><button type="button" class="hbk" data-hclose>'+J.back+'<span>'+from+'</span></button>'+(aiBar?'<span class="sp"></span>'+aiBar:"")+'</div><div><div class="hmeta"><span class="hlab">'+(x.k.done?"Lengkap":x.k.filled?"Sebagian":"Belum diisi")+'</span>'+esc(p.unit)+' · '+fMonth(mo)+'</div><h1 class="h1 s">'+esc(p.name)+'</h1>';
  if(p.goal)b+='<p class="hsub">'+esc(p.goal)+'</p>';
  const jInfo=jadwalInfo(p,mo,can),ubahIndBtn=can?'<button type="button" class="jl" data-hact="program-ubah" data-id="'+esc(p.id)+'">Ubah indikator</button>':"";
  b+=ubahIndBtn?(jInfo.includes("data-jubah=")?jInfo.replace(/(<button[^>]*data-jubah="[^"]*"[^>]*>Ubah jadwal<\/button>)/,"$1"+ubahIndBtn):jInfo.replace(/<\/div>$/,ubahIndBtn+"</div>")):jInfo;
  b+='<div class="lin"><i style="width:'+(x.k.n?x.k.filled/x.k.n*100:x.r?100:0)+'%"></i></div><p class="hhint m0" id="hpFill">'+x.k.filled+' dari '+x.k.n+' indikator terisi'+(x.r&&!repDraft?"":", belum disimpan")+'</p>';
  b+='<div class="hleg">'+hpDot("","sd ok")+'≥ 100%'+hpDot("","sd wt")+'60-99%'+hpDot("","sd lt")+'< 60%'+hpDot("","sd none")+'belum diisi</div>';
  b+='<div class="hbox hp-ai-banner" id="hpRepAiBanner" role="status"'+(top.aiBanner?"":" hidden")+'>'+J.tanya+'<span>'+esc(top.aiBanner||"")+'</span></div>';
  if(can&&typeof hpDrafBannerHtml==="function")b+=hpDrafBannerHtml("laporan",top);
  b+='<form id="hpRep" data-hform="laporan" data-id="'+esc(p.id)+'" data-mo="'+mo+'">'+(rsEff.length?rsEff.map((i,idx)=>hpIndCard(i,rEff,can,idx)).join(""):'<p class="hhint">Program ini belum memiliki indikator. Laporan tetap bisa disimpan.</p>');
  if(can)b+='<div class="hlbl">Catatan bulan ini (opsional)</div><textarea class="hta" name="notes" maxlength="1000" rows="3" placeholder="Tulis catatan singkat">'+esc(rEff?.notes)+'</textarea><p class="hhint">'+J.info+'Realisasi dari kegiatan mengikuti tanggal pelaksanaan (WIB). Kosong berarti belum diketahui, bukan nol.</p>';
  else if(x.r?.notes)b+='<p class="hhint">Catatan: '+esc(x.r.notes)+'</p>';
  b+='</form>';
  const linked=db.activities.filter(a=>a.program===p.id&&a.published&&(a.day.slice(0,7)===mo||(a.actual||"").slice(0,7)===mo));
  b+=hpSec("Kegiatan terkait",linked.length)+(linked.length?linked.map(a=>hpRow(a,{})).join(""):'<p class="hnone">Belum ada kegiatan yang dihubungkan ke program ini pada bulan ini.</p>')+'</div>';
  return {body:b,foot:can?hpBig("Simpan laporan",'data-hsubmit="laporan"'):""};
}
// Hitung ulang persen dan dot saat target atau realisasi diketik (belum disimpan).
function hpRepSync(form){
  $$(".hic",form).forEach(c=>{
    const t=$('input[name^="target-"]',c),a=$('input[name^="actual-"]',c),auto=c.dataset.auto;if(!t)return;
    const tv=t.value===""?null:+t.value,av=a?(a.value===""?null:+a.value):(auto===""?null:+auto);
    const pc=HPL.pctOf({target:tv,actual:av,status:"Lengkap"});
    $(".hpc",c).innerHTML=pc!==null?' · <em class="pc '+HPL.dotCls(pc)+'">'+pc+'%</em>':'';
    $(".h .hdot",c).className="hdot sd "+HPL.dotCls(pc);
  });
  const f=$("#hpFill");if(f&&!/belum disimpan/.test(f.textContent))f.textContent+=", belum disimpan";
  if(typeof hpDrafLaporanJadwal==="function")hpDrafLaporanJadwal(form);
}
async function hpSaveReport(form,button){
  const p=prg(form.dataset.id),mo=form.dataset.mo,d=new FormData(form);
  const raw=Object.fromEntries(p.indicators.map(i=>[i.id,{target:d.get("target-"+i.id),actual:d.get("actual-"+i.id),stage:d.get("stage-"+i.id),noActivity:d.has("zero-"+i.id)}]));
  await saveReport(p,raw,d.get("notes"),button,mo);
  if(typeof hpDrafHapus==="function")hpDrafHapus("laporan",form.dataset.id+"@"+form.dataset.mo);
  const curTop=typeof hpTop==="function"?hpTop():null;
  if(curTop&&curTop.o==="lengkapi"&&curTop.id===form.dataset.id){
    const hadDraft=!!(curTop.drafPulih||curTop._repDraft);
    curTop.drafPulih=false;delete curTop.drafWaktu;delete curTop._repDraft;
    if(hadDraft&&typeof hpOverlay==="function")hpOverlay();
  }
}
function hpPustakaSync(top){
  const root=$("#hpPustaka");if(!root||!top)return;
  if(!top.editUsulan)top.editUsulan={};
  $$("[data-husulan-card]",root).forEach(card=>{
    const pid=card.dataset.husulanCard;if(!pid)return;
    const cur=top.editUsulan[pid]||(top.editUsulan[pid]={});
    const lbl=$("[data-husulan-edit-label]",card),typ=$("[data-husulan-edit-type]",card),unt=$("[data-husulan-edit-unit]",card),prv=$("[data-husulan-edit-priv]",card),nte=$("[data-husulan-note]",card);
    if(lbl)cur.label=lbl.value;
    if(typ)cur.field_type=typ.value;
    if(unt)cur.unit_or_options=unt.value;
    if(prv)cur.is_private=!!prv.checked;
    if(nte)cur.admin_note=nte.value;
  });
  const adBox=$("[data-hpust-add-box]",root);
  if(adBox){
    const ad=top.addDraft||(top.addDraft={label:"",field_type:"number",unit_or_options:"",activity_types:[],is_private:false});
    const nl=$("[data-hpust-new-label]",adBox),nt=$("[data-hpust-new-type]",adBox),nu=$("[data-hpust-new-unit]",adBox),np=$("[data-hpust-new-priv]",adBox);
    if(nl)ad.label=nl.value;
    if(nt)ad.field_type=nt.value;
    if(nu)ad.unit_or_options=nu.value;
    if(np)ad.is_private=!!np.checked;
  }
}
function hpPustaka(top){
  if(!isAdmin())return null;
  if(!top.tab)top.tab="usulan";
  if(!top.editUsulan)top.editUsulan={};
  if(!top.addDraft)top.addDraft={label:"",field_type:"number",unit_or_options:"",activity_types:[],is_private:false};
  const CP=globalThis.CEDC_PUSTAKA,KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const jenisList=KJ?.URUTAN_JENIS||["acara","kunjungan","rapat","layanan","dokumen"];
  const allUsulan=Array.isArray(db.usulan)?db.usulan:[];
  const pending=allUsulan.filter(u=>u.status==="pending");
  const history=allUsulan.filter(u=>u.status!=="pending").slice(0,15);
  const allPustaka=(Array.isArray(db.pustaka)?db.pustaka:[]).slice().sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0)||String(a.label||"").localeCompare(String(b.label||""),"id"));
  const activeItems=allPustaka.filter(x=>x.status==="active");
  const archivedItems=allPustaka.filter(x=>x.status==="archived");
  let b='<div id="hpPustaka"><div class="hfh"><button type="button" class="hib" data-hclose aria-label="Tutup">'+J.x+'</button><h1 class="h2">Kelola pustaka isian</h1><span class="hfx">Admin CEDC</span></div>';
  b+='<div class="seg2 hpustaka-tabs" role="tablist"><button type="button" role="tab" data-hpust-tab="usulan" aria-selected="'+(top.tab==="usulan")+'" aria-pressed="'+(top.tab==="usulan")+'">Usulan masuk'+(pending.length?" ("+pending.length+")":"")+'</button><button type="button" role="tab" data-hpust-tab="aktif" aria-selected="'+(top.tab==="aktif")+'" aria-pressed="'+(top.tab==="aktif")+'">Pustaka aktif ('+activeItems.length+')</button></div>';
  if(top.tab==="usulan"){
    if(!pending.length){
      b+=hpEmpty("Belum ada usulan menunggu","Usulan isian baru dari PIC unit akan tampil di sini untuk ditinjau Admin.");
    }else{
      b+='<div class="hpust-list">'+pending.map(u=>{
        if(!top.editUsulan[u.proposal_id]){
          top.editUsulan[u.proposal_id]={label:u.label||"",field_type:u.field_type||"text",unit_or_options:u.unit_or_options||"",activity_types:Array.isArray(u.activity_types)?[...u.activity_types]:[],is_private:!!u.is_private,admin_note:u.admin_note||""};
        }
        const ed=top.editUsulan[u.proposal_id],edTypes=Array.isArray(ed.activity_types)?ed.activity_types:[];
        const detLbl=ed.field_type==="number"?"Satuan":ed.field_type==="select"?"Pilihan (pisahkan | )":"Petunjuk (opsional)";
        return '<div class="hpustaka-card" data-husulan-card="'+esc(u.proposal_id)+'">'+
          '<div class="hpust-meta">'+hpU(u.unit_id)+'<span>'+esc(u.proposed_by||"")+'</span><span class="hlab">Menunggu</span></div>'+
          '<p class="hpust-reason"><b>Alasan pengusul:</b> '+esc(u.reason||"-")+'</p>'+
          '<div class="hpust-grid">'+
          hpFl("Nama isian",'<input data-husulan-edit-label maxlength="90" value="'+esc(ed.label)+'">')+
          hpFl("Tipe",'<select data-husulan-edit-type aria-label="Tipe isian">'+[["number","Angka"],["select","Pilihan"],["text","Teks"]].map(([k,l])=>'<option value="'+k+'"'+(ed.field_type===k?" selected":"")+'>'+l+'</option>').join("")+'</select>')+
          hpFl(detLbl,'<input data-husulan-edit-unit maxlength="200" value="'+esc(ed.unit_or_options)+'">')+
          '</div>'+
          '<div class="hlbl m0">Jenis kegiatan <span class="hopt">(kosong = semua)</span></div>'+
          '<div class="hchips wrap hpust-jwrap">'+jenisList.map(k=>{const on=edTypes.includes(k);return '<button type="button" class="hchip'+(on?" on":"")+'" data-husulan-edit-jenis="'+esc(k)+'" data-pid="'+esc(u.proposal_id)+'" aria-pressed="'+on+'">'+esc(k)+'</button>';}).join("")+'</div>'+
          '<label class="hzero"><input type="checkbox" data-husulan-edit-priv'+(ed.is_private?" checked":"")+'> Data privat (hanya unit pemilik, Admin, dan Analis)</label>'+
          hpFl("Catatan Admin (wajib jika menolak)",'<textarea data-husulan-note maxlength="300" rows="2" placeholder="Catatan untuk pengusul">'+esc(ed.admin_note)+'</textarea>')+
          '<div class="hrowr"><button type="button" class="hab" data-husulan-reject="'+esc(u.proposal_id)+'">Tolak</button><button type="button" class="hab f" data-husulan-approve="'+esc(u.proposal_id)+'">Setujui &amp; masukkan ke pustaka</button></div>'+
          '</div>';
      }).join("")+'</div>';
    }
    if(history.length){
      b+=hpSec("Riwayat tinjauan",history.length)+'<div class="hpust-hist">'+history.map(u=>'<div class="hpustaka-item"><div><b>'+esc(u.label)+'</b><small>'+esc(u.unit_id)+' · '+(u.status==="approved"?"Disetujui ("+esc(u.approved_field_id||"")+")":"Ditolak")+(u.admin_note?" · "+esc(u.admin_note):"")+'</small></div><span class="hlab'+(u.status==="approved"?" ok":"")+'">'+(u.status==="approved"?"Disetujui":"Ditolak")+'</span></div>').join("")+'</div>';
    }
  }else{
    const ad=top.addDraft,adTypes=Array.isArray(ad.activity_types)?ad.activity_types:[];
    const adLbl=ad.field_type==="number"?"Satuan":ad.field_type==="select"?"Pilihan (pisahkan | )":"Petunjuk (opsional)";
    b+='<div class="hpust-top-acts"><button type="button" class="hab f" data-hpust-add-open>'+(top.addOpen?"Tutup formulir":"+ Tambah isian baru")+'</button></div>';
    if(top.addOpen){
      b+='<div class="hpustaka-card" data-hpust-add-box><div class="hlbl m0">Tambah isian baru langsung ke pustaka aktif</div>'+
        '<div class="hpust-grid">'+
        hpFl("Nama isian",'<input data-hpust-new-label maxlength="90" value="'+esc(ad.label||"")+'" placeholder="Misalnya Jumlah mitra hadir">')+
        hpFl("Tipe",'<select data-hpust-new-type aria-label="Tipe isian baru">'+[["number","Angka"],["select","Pilihan"],["text","Teks"]].map(([k,l])=>'<option value="'+k+'"'+(ad.field_type===k?" selected":"")+'>'+l+'</option>').join("")+'</select>')+
        hpFl(adLbl,'<input data-hpust-new-unit maxlength="200" value="'+esc(ad.unit_or_options||"")+'" placeholder="Satuan, pilihan |, atau petunjuk">')+
        '</div>'+
        '<div class="hlbl m0">Jenis kegiatan <span class="hopt">(kosong = semua)</span></div>'+
        '<div class="hchips wrap hpust-jwrap">'+jenisList.map(k=>{const on=adTypes.includes(k);return '<button type="button" class="hchip'+(on?" on":"")+'" data-hpust-new-jenis="'+esc(k)+'" aria-pressed="'+on+'">'+esc(k)+'</button>';}).join("")+'</div>'+
        '<label class="hzero"><input type="checkbox" data-hpust-new-priv'+(ad.is_private?" checked":"")+'> Data privat (hanya unit pemilik, Admin, dan Analis)</label>'+
        '<div class="hrowr"><button type="button" class="hab" data-hpust-add-open>Batal</button><button type="button" class="hab f" data-hpust-new-save>Simpan ke pustaka</button></div></div>';
    }
    b+=hpSec("Isian aktif",activeItems.length);
    b+=activeItems.length?activeItems.map(it=>{
      const meta=[CP?.LABEL_TIPE?.[it.field_type]||it.field_type,it.unit||(it.options?.length?it.options.join(" | "):it.placeholder||""),it.is_private?"Privat":""].filter(Boolean).join(" · ");
      return '<div class="hpustaka-item" data-hpust-item="'+esc(it.field_id)+'"><div><b>'+esc(it.label)+'</b><small><code>'+esc(it.field_id)+'</code> · '+esc(meta)+'</small></div><button type="button" class="hab" data-hpust-toggle="'+esc(it.field_id)+'">Arsipkan</button></div>';
    }).join(""):'<p class="hnone">Belum ada isian aktif.</p>';
    if(archivedItems.length){
      b+=hpSec("Diarsipkan",archivedItems.length)+archivedItems.map(it=>{
        const meta=[CP?.LABEL_TIPE?.[it.field_type]||it.field_type,it.unit||(it.options?.length?it.options.join(" | "):it.placeholder||"")].filter(Boolean).join(" · ");
        return '<div class="hpustaka-item arch" data-hpust-item="'+esc(it.field_id)+'"><div><b>'+esc(it.label)+'</b><small><code>'+esc(it.field_id)+'</code> · '+esc(meta)+'</small></div><button type="button" class="hab f" data-hpust-toggle="'+esc(it.field_id)+'">Aktifkan lagi</button></div>';
      }).join("");
    }
  }
  return {body:b+'</div>',foot:""};
}

// ===== hp/06_program.js
// Versi HP layar 8 "Program baru" / "Ubah program & indikator" (halaman penuh): nama, tujuan, indikator dan cara terisinya.
// (c) CEDC UNPRI. Dibuka dari Pilih program, Detail kegiatan ("Buat program dari kegiatan ini"), Laporan, atau Lengkapi laporan ("Ubah indikator").
let pdraft=null;
const HPIND_FB={
  COUNT:["Dihitung otomatis dari jumlah kegiatan","Tiap kegiatan yang dilaporkan Terlaksana menambah angka 1 secara otomatis."],
  SUM:["Dijumlah dari laporan kegiatan","Angka diisi tiap kali Lapor kegiatan (mis. jumlah peserta), lalu dijumlah otomatis di laporan bulanan."],
  MANUAL:["Diisi sendiri tiap bulan","Angka diketik langsung oleh PIC di halaman Lengkapi laporan bulanan."],
  STAGE:["Tahapan pekerjaan","Kemajuan ditulis berupa tahapan (mis. draf, review, disahkan) tanpa target angka."]
};
const HPSAT_FB=[
  {grup:"Orang & Peserta",daftar:["orang","mahasiswa","kehadiran","peserta","responden","dosen","praktisi"]},
  {grup:"Kegiatan & Layanan",daftar:["kegiatan","sesi","batch","pelatihan","audiensi","kunjungan"]},
  {grup:"Mitra & Unit",daftar:["institusi","mitra","fakultas","prodi","unit","kampus","unit usaha"]},
  {grup:"Dokumen & Capaian",daftar:["dokumen","SOP","temuan","peluang","tahap","skor","% lulusan","% responden","bulan"]}
];
const HPMETHOD=(()=>{
  const CI=globalThis.CEDC_INDIKATOR,order=CI?.URUTAN_METODE||["COUNT","SUM","MANUAL","STAGE"],out={};
  order.forEach(k=>{out[k]=CI?.labelMetode&&CI?.ketMetode?[CI.labelMetode(k),CI.ketMetode(k)]:HPIND_FB[k];});
  return out;
})();
const HPMICON={COUNT:J.sync,SUM:J.sync,MANUAL:J.pen,STAGE:J.flag};
function hpIsUtama(idx){const CI=globalThis.CEDC_INDIKATOR;return CI?.utama?CI.utama(idx):Number(idx)===0;}
function hpNormTxt(s){return String(s||"").trim().toLowerCase().replace(/\s+/g," ");}
function hpSatGroups(){const CI=globalThis.CEDC_INDIKATOR;return CI?.SATUAN_STANDAR?.length?CI.SATUAN_STANDAR:HPSAT_FB;}
function hpSatMatch(s){
  const q=hpNormTxt(s);if(!q)return "";
  for(const g of hpSatGroups()){for(const it of g.daftar){if(hpNormTxt(it)===q)return it;}}
  return "";
}
function hpSatIsCustom(x){
  if(!x)return false;
  if(x.customSatuan)return true;
  const v=String(x.measure||"").trim();
  return !!v&&!hpSatMatch(v);
}
function hpNewIndId(pid,used){
  let id="";
  do{
    const s=String(uuid()).replace(/[^A-Za-z0-9]/g,"").slice(0,8)||String(Date.now()).slice(-8);
    id=String(pid).slice(0,88)+"-i-"+s;
  }while(used.has(id));
  used.add(id);
  return id;
}
function hpProgramStart(from,aid){
  const a=act(aid),name=from==="buat"?hdraft.title:a?.title||"";
  pdraft={editId:"",name:"",goal:"",activityType:"",pinnedFields:[],inds:[],open:-1,hint:name,jadwal:{mode:"activity",bulan:[]}};
  hpOpen("program",{from,aid:aid||""});
}
function hpProgramEdit(pid){
  const p=prg(pid),KJ=globalThis.CEDC_KEGIATAN_JENIS;if(!owned()||!p||p.unit!==unit)return;
  pdraft={
    editId:p.id,
    name:p.name||"",
    goal:p.goal||"",
    activityType:p.activityType||KJ?.dariKatalog?.(p.id)||"",
    pinnedFields:Array.isArray(p.pinnedFields)?[...p.pinnedFields]:[],
    inds:(p.indicators||[]).map(i=>{
      const std=hpSatMatch(i.measure);
      return {id:i.id,name:i.name||"",measure:i.measure||"",method:i.method||"MANUAL",definition:i.definition||"",customSatuan:!!(String(i.measure||"").trim()&&!std),lastStd:std||""};
    }),
    open:-1,
    hint:"",
    jadwal:JD.baca(p.jadwal)
  };
  hpOpen("program",{from:"lengkapi",editId:p.id});
}
function hpJenisFields(sel){
  const KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const list=KJ?.daftarJenis?KJ.daftarJenis():[
    {kode:"acara",label:"Acara dengan peserta",ket:"Isi angka hasil kegiatan, pilih fakultas sasaran bila relevan, dan saklar peserta eksternal."},
    {kode:"kunjungan",label:"Kunjungan atau audiensi",ket:"Daftar peserta eksternal tampil otomatis dan wajib minimal 1 orang."},
    {kode:"rapat",label:"Rapat atau koordinasi",ket:"Isian inti ringkas tanpa daftar hadir internal; tersedia saklar opsional bila ada peserta di luar CEDC."},
    {kode:"layanan",label:"Layanan rutin",ket:"Isi angka hasil layanan bila ada indikator jumlah laporan dan saklar opsional peserta eksternal."},
    {kode:"dokumen",label:"Pekerjaan dokumen atau sistem",ket:"Isian inti ringkas (status, tanggal, kendala, tindak lanjut) dan saklar opsional peserta eksternal."}
  ];
  return '<div class="hlbl">Jenis kegiatan utama program</div><div class="hjenis-grp" role="radiogroup" aria-label="Jenis kegiatan utama program">'+
    list.map(j=>{const on=sel===j.kode;return '<button type="button" class="hrad'+(on?" on":"")+'" data-hjenis="'+esc(j.kode)+'" role="radio" aria-checked="'+on+'"><span class="o"></span><span><b>'+esc(j.label)+'</b><small>'+esc(j.ket)+'</small></span></button>';}).join("")+
    '</div>';
}
function hpSatField(x,n){
  const custom=hpSatIsCustom(x),std=hpSatMatch(x.measure),selId="hpSatSel"+n,inpId="hpSatInp"+n;
  const opts='<option value="">Pilih satuan standar...</option>'+hpSatGroups().map(g=>'<optgroup label="'+esc(g.grup)+'">'+g.daftar.map(s=>'<option value="'+esc(s)+'"'+(!custom&&std===s?" selected":"")+'>'+esc(s)+'</option>').join("")+'</optgroup>').join("");
  return '<div class="hsat"><div class="hsat-h"><label for="'+selId+'">Satuan</label><span class="hsat-mode'+(custom?" custom":"")+'">'+(custom?"Tulis satuan sendiri":"Dari daftar standar")+'</span></div>'+
    '<div class="hsat-row"><select id="'+selId+'" class="hsat-sel" data-hsat-sel aria-label="Satuan standar">'+opts+'</select>'+
    '<button type="button" class="hsat-lain'+(custom?" on":"")+'" data-hsat-lain="'+n+'" aria-pressed="'+custom+'"><span aria-hidden="true">'+(custom?"&#10003;":"+")+'</span><span>Lainnya</span></button></div>'+
    (custom?'<div class="hsat-custom"><input id="'+inpId+'" data-hf="measure" maxlength="40" value="'+esc(x.measure)+'" placeholder="Ketik satuan sendiri, mis. artikel, video, beasiswa"><p class="hsat-hint">Gunakan satuan singkat dan jelas (tanpa angka). Klik <b>Lainnya</b> lagi atau pilih dari daftar untuk kembali.</p></div>':'')+
    '</div>';
}
function hpIndEditor(x,n){
  const utamaBadge=hpIsUtama(n)?' <span class="hutama">Utama</span>':"";
  return '<div class="hied" data-hidx="'+n+'">'+hpFl("Nama indikator"+utamaBadge,'<input data-hf="name" maxlength="90" value="'+esc(x.name)+'" placeholder="Misalnya Mahasiswa dilayani">',"big")+
   hpSatField(x,n)+
   '<div class="hlbl">Bagaimana angka ini didapat?</div><div role="radiogroup" aria-label="Bagaimana angka ini didapat?">'+Object.entries(HPMETHOD).map(([k,[t,s]])=>'<button type="button" class="hrad'+(x.method===k?" on":"")+'" data-hmethod="'+k+'" role="radio" aria-checked="'+(x.method===k)+'"><span class="o"></span><span><b>'+esc(t)+'</b><small>'+esc(s)+'</small></span></button>').join("")+'</div>'+
   hpFl("Arti indikator (1 kalimat sederhana)",'<input data-hf="definition" maxlength="350" value="'+esc(x.definition)+'" placeholder="Misalnya: Berapa mahasiswa yang mengikuti konsultasi karier bulan ini">')+
   '<div class="hrowr"><button type="button" class="hlink m" data-hindrm="'+n+'">Hapus indikator</button><button type="button" class="hab" data-hindopen="-1">Selesai</button></div></div>';
}
function hpPinnedFieldsHtml(pinned){
  const sel=Array.isArray(pinned)?pinned:[];
  if(isAdmin()){
    const actP=activePustaka();
    const archSel=sel.filter(fid=>!actP.some(x=>x.field_id===fid));
    if(!actP.length&&!archSel.length)return "";
    return '<div class="hlbl">Isian khusus program <span class="hopt">(opsional)</span></div>'+
      '<p class="hhint m0">Isian terpilih otomatis muncul saat PIC melapor kegiatan program ini.</p>'+
      '<div class="hchips wrap hpinned-wrap">'+
      actP.map(x=>{const on=sel.includes(x.field_id);return '<button type="button" class="hchip'+(on?" on":"")+'" data-hpinned="'+esc(x.field_id)+'" aria-pressed="'+on+'">'+esc(x.label)+'</button>';}).join("")+
      archSel.map(fid=>{const d=pustakaById(fid);return '<button type="button" class="hchip on" data-hpinned="'+esc(fid)+'" aria-pressed="true">'+esc(d?.label||fid)+' (diarsipkan)</button>';}).join("")+
      '</div>';
  }
  const activeSel=sel.filter(fid=>{const d=pustakaById(fid);return d&&d.status==="active";});
  if(!activeSel.length)return "";
  return '<div class="hlbl">Isian khusus program</div>'+
    '<div class="hchips wrap hpinned-wrap">'+
    activeSel.map(fid=>{const d=pustakaById(fid);return '<span class="hchip on">'+esc(d?.label||fid)+'</span>';}).join("")+
    '</div><p class="hhint m0">Diatur oleh Admin CEDC.</p>';
}
function hpProgram(top){
  if(!owned()||!pdraft)return null;
  const isEdit=!!pdraft.editId,CI=globalThis.CEDC_INDIKATOR,maksInd=CI?.MAKS_INDIKATOR||3;
  const warnMaks=pdraft.inds.length>maksInd?'<div class="hwarn hsoft" role="status">'+J.info+'<span>'+esc(CI?.PERINGATAN_MAKS||"Disarankan maksimal 3 indikator agar laporan bulanan tetap ringkas.")+'</span></div>':"";
  const sug=!isEdit?m.suggestions(unit,pdraft.name||pdraft.hint):null,a=!isEdit?act(top.aid):null;
  let b='<div class="hfh"><button type="button" class="hib" data-hclose aria-label="Tutup">'+J.x+'</button><h1 class="h2">'+(isEdit?"Ubah program &amp; indikator":"Program baru")+'</h1><span class="hfx">'+esc(unit)+(isEdit?' · ubah indikator':a?' · dibuka dari '+esc(a.title):top.from==="buat"&&hdraft.title?' · dibuka dari '+esc(hdraft.title):'')+'</span></div><form id="hpProg" data-hform="program" autocomplete="off"><div class="pgw"><div class="pgl">';
  if(a)b+='<p class="hhint m0">Setelah disimpan, kegiatan <b>'+esc(a.title)+'</b> langsung terhubung ke program ini.</p>';
  else if(!isEdit&&top.from==="buat")b+='<p class="hhint m0">Setelah disimpan, Anda kembali ke kegiatan baru dengan program ini terpilih.</p>';
  b+=hpFl("Nama program",'<input name="name" required maxlength="110" value="'+esc(pdraft.name)+'" placeholder="Misalnya Konsultasi Karir Mahasiswa">',"big");
  b+=hpFl("Tujuan atau luaran (opsional)",'<input name="goal" maxlength="500" value="'+esc(pdraft.goal)+'">');
  b+=(isEdit?"":miripBox(pdraft.name||pdraft.hint))+hpJenisFields(pdraft.activityType)+jadwalFields(pdraft.jadwal)+hpPinnedFieldsHtml(pdraft.pinnedFields);
  if(!isEdit)b+='<div class="hsug" id="hpPSug">'+(sug?'<b>Contoh unit:</b> '+esc(sug.name)+'. '+esc(sug.example):'Sebutkan luaran agar indikatornya bisa dibedakan.')+(sug&&!pdraft.inds.length?'<br><button type="button" class="hlink m" data-hact="pakai-contoh">Pakai contoh indikator</button>':'')+'</div>';
  if(a)b+='<div class="wcard pdk"><div class="hrl">Dari kegiatan</div><div class="hev" style="--c:'+cv(a.unit)+'"><span class="ln"></span><span class="bd"><b>'+esc(a.title)+'</b><small>'+esc(fShort(a.day))+' · otomatis terhubung</small></span></div></div>';
  b+='</div><div class="pgr">'+hpSec("Indikator",pdraft.inds.length)+'<div id="hpInds">'+pdraft.inds.map((x,n)=>{
    if(n===pdraft.open)return hpIndEditor(x,n);
    const def=String(x.definition||"").trim(),lbl=HPMETHOD[x.method]?.[0]||x.method;
    return '<button type="button" class="hind" data-hindopen="'+n+'"><span class="ic">'+(HPMICON[x.method]||J.pen)+'</span><span class="bd"><span class="ht"><b>'+esc(x.name||"(tanpa nama)")+'</b>'+(hpIsUtama(n)?'<span class="hutama">Utama</span>':"")+'</span>'+(def?'<span class="harti">'+esc(def)+'</span>':"")+'<small>'+esc(x.measure||"satuan belum diisi")+' · '+esc(lbl)+'</small></span>'+J.chd+'</button>';
  }).join("")+'</div>';
  b+=warnMaks;
  b+='<button type="button" class="hlink" data-hact="ind-tambah">'+J.plus+'Tambah indikator</button>';
  b+=pdraft.inds.length?"":'<p class="hhint">Indikator boleh ditambah nanti. Program tanpa indikator tetap bisa dilaporkan.</p>';
  const footNote=isEdit?"Perubahan program dan indikator berlaku di laporan bulanan.":a?"Setelah disimpan, kegiatan ini langsung terhubung ke program.":top.from==="buat"?"Setelah disimpan, Anda kembali ke kegiatan dengan program ini terpilih.":"Program tampil di Laporan "+esc(unit)+" mulai bulan ini.";
  return {body:b+'</div></div></form>',foot:(hpW()?'<span class="hfn">'+footNote+'</span>':'')+hpBig(isEdit?"Simpan perubahan":"Simpan program",'data-hsubmit="program"')};
}
function hpProgSync(form){
  const d=new FormData(form);pdraft.name=d.get("name")||"";pdraft.goal=d.get("goal")||"";if($(".jd",form))pdraft.jadwal=jadwalMentah(form);
  $$(".hied",form).forEach(el=>{
    const x=pdraft.inds[+el.dataset.hidx];if(!x)return;
    $$("[data-hf]",el).forEach(i=>{x[i.dataset.hf]=i.value;});
    const sel=$("[data-hsat-sel]",el),inp=$('[data-hf="measure"]',el);
    if(inp)x.measure=inp.value;
    else if(sel)x.measure=sel.value;
  });
}
async function hpSaveProgram(top){
  const form=$("#hpProg"),KJ=globalThis.CEDC_KEGIATAN_JENIS;if(form)hpProgSync(form);
  const jenisOk=KJ?.adalahJenis?KJ.adalahJenis(pdraft.activityType):["acara","kunjungan","rapat","layanan","dokumen"].includes(pdraft.activityType);
  if(!jenisOk)throw new Error("Pilih jenis kegiatan utama program.");
  if(pdraft.editId){
    const existing=prg(pdraft.editId);
    if(!owned()||!existing||existing.unit!==unit)throw new Error("Hanya PIC unit pemilik yang bisa mengubah program ini.");
    const name=String(pdraft.name||"").trim().slice(0,110);
    if(!name)throw new Error("Isi nama program.");
    if(db.programs.some(x=>x.unit===existing.unit&&x.id!==existing.id&&hpNormTxt(x.name)===hpNormTxt(name)))throw new Error("Nama program ini sudah ada di unit. Pilih program yang terdaftar.");
    if(pdraft.inds.length>16)throw new Error("Maksimal 16 indikator.");
    const usedIds=new Set(pdraft.inds.map(x=>x.id).filter(Boolean));
    const indicators=pdraft.inds.map(x=>{
      const iname=String(x.name||"").trim().slice(0,90),imeasure=String(x.measure||"").trim().slice(0,40),idef=String(x.definition||"").trim().slice(0,350);
      if(!iname||!imeasure||!Object.hasOwn(HPMETHOD,x.method))throw new Error("Isi nama, satuan, dan metode setiap indikator.");
      const id=x.id&&/^[A-Za-z0-9-]{1,100}$/.test(x.id)?x.id:hpNewIndId(existing.id,usedIds);
      return {id,name:iname,measure:imeasure,method:x.method,definition:idef};
    });
    if(new Set(indicators.map(i=>hpNormTxt(i.name))).size!==indicators.length)throw new Error("Nama indikator tidak boleh sama.");
    const j=jadwalCek(pdraft.jadwal||existing.jadwal||{mode:"activity"},JD.baca(existing.jadwal));
    const nextPinned=isAdmin()?(Array.isArray(pdraft.pinnedFields)?[...new Set(pdraft.pinnedFields.filter(Boolean))]:[]):(Array.isArray(existing.pinnedFields)?[...existing.pinnedFields]:[]);
    const updated={...existing,id:existing.id,unit:existing.unit,name,goal:String(pdraft.goal||"").trim().slice(0,500),activityType:pdraft.activityType,pinnedFields:nextPinned,jadwal:j,indicators};
    if(existing.revision!==undefined)updated.revision=existing.revision;
    const saved=await persist("program",updated);
    const next=saved?.record?{...updated,...saved.record}:updated;
    if(saved?.revision!==undefined)next.revision=saved.revision;
    const at=db.programs.findIndex(x=>x.id===existing.id);
    if(at>=0)db.programs[at]=next;else db.programs.push(next);
    save();pdraft=null;
    tnyCatat("Tercatat: program "+next.id+" ("+next.name+") diperbarui.");
    hpBack(1);snack("Perubahan program dan indikator tersimpan.");return;
  }
  const j=jadwalCek(pdraft.jadwal||{mode:"monthly"},{dibuat:today().slice(0,7)});
  const nextPinned=isAdmin()&&Array.isArray(pdraft.pinnedFields)?[...new Set(pdraft.pinnedFields.filter(Boolean))]:[];
  const p=m.addProgram({...db,programs:[...db.programs]},unit,uuid(),pdraft.name,pdraft.goal,pdraft.inds.map(x=>({name:x.name,measure:x.measure,method:x.method,definition:x.definition||""})),pdraft.activityType,nextPinned);
  p.activityType=pdraft.activityType;p.pinnedFields=nextPinned;p.jadwal=j;await persist("program",p);db.programs.push(p);save();pdraft=null;
  tnyCatat("Tercatat: program "+p.id+" ("+p.name+") disimpan.");
  if(top.from==="buat"){hdraft.program=p.id;hdraft.lapor=true;hpBack(hs.st.length>=2&&hs.st[hs.st.length-2].o==="pilih"?2:1);snack("Program tersimpan dan terpilih.");return;}
  const a=act(top.aid);
  if(a&&related(a)){const u=m.classify(db,unit,{...a},"report",p.id);await persist("activity",u);Object.assign(a,u);save();hpBack(1);snack("Program tersimpan. Kegiatan terhubung ke "+p.name+".");return;}
  hpBack(1);snack("Program tersimpan. Laporan bulanannya belum dibuat.");
}

// ===== hp/07_kegiatan.js
// Versi HP layar 9 "Detail kegiatan" dan layar 6 "Lapor kegiatan" (lembar bawah). (c) CEDC UNPRI.
function hpWhen(a){return fShort(a.day)+" · "+hpTime(a);}
function hpInfo(a,p){
  const r=(ic,t,s)=>'<div class="hmt">'+ic+'<span>'+t+(s?'<small>'+s+'</small>':'')+'</span></div>';
  return r(J.clock,esc(HARI[dow(a.day)]+", "+dnum(a.day)+" "+B3[mnum(a.day)]+" · "+hpTime(a)))+(a.location?r(J.pin,esc(a.location)):"")+
    (a.meet==="ready"?r(J.cam,"Google Meet",live?"Tautan ada di acara Master Agenda":"Simulasi"):"")+r(J.ppl,esc(inviteText(a)))+
    (p?r(J.doc,esc(p.name),"Program yang dilaporkan"):"")+(a.notes?r(J.note,'<span class="pre">'+esc(a.notes)+'</span>'):"");
}
function hpStatusLine(a){
  if(a.status==="done")return '<span class="hlab ok">Terlaksana'+(a.actual?" · "+fShort(a.actual):"")+'</span>';
  if(a.status==="cancelled")return '<span class="hlab">Dibatalkan</span>';
  if(!a.published&&a.kind!=="draft")return '<span class="hlab">Belum terbit</span>';
  if(hpCanLapor(a)&&a.day<today()){const late=HPL.dayDiff(a.day,today());return '<span class="hlab"><em class="late">Belum dilaporkan'+(late>0?' · lewat '+late+' hari':'')+'</em></span>';}
  return '<span class="hlab">'+(a.kind==="draft"?"Draf":types[a.kind])+'</span>';
}
function hpProgIndBox(p){
  if(!p||!Array.isArray(p.indicators)||!p.indicators.length)return "";
  const CI=globalThis.CEDC_INDIKATOR;
  return '<div class="hpind"><div class="hpind-h"><span>Indikator program</span><span>'+p.indicators.length+' indikator</span></div>'+
    p.indicators.map((i,idx)=>{
      const isUtama=CI?.utama?CI.utama(idx):Number(idx)===0;
      const auto=CI?.otomatis?CI.otomatis(i.method):(i.method==="COUNT"||i.method==="SUM");
      const lbl=CI?.labelMetode?CI.labelMetode(i.method):({COUNT:"Dihitung otomatis dari jumlah kegiatan",SUM:"Dijumlah dari laporan kegiatan",MANUAL:"Diisi sendiri tiap bulan",STAGE:"Tahapan pekerjaan"}[i.method]||i.method);
      const ic=auto?J.sync:i.method==="STAGE"?J.flag:J.pen;
      const def=String(i.definition||"").trim(),unik=CI?.infoUnik?CI.infoUnik(i.id||i.indicator_id||""):"";
      return '<div class="hdind"><div class="ht"><b>'+esc(i.name)+'</b>'+(isUtama?'<span class="hutama">Utama</span>':"")+'</div>'+(def?'<p class="harti">'+esc(def)+'</p>':"")+'<small class="hcara'+(auto?" auto":"")+'">'+ic+'<span>'+esc(lbl)+' · '+esc(i.measure)+'</span></small>'+(unik?'<p class="hunik">'+J.info+'<span>'+esc(unik)+'</span></p>':"")+'</div>';
    }).join("")+'</div>';
}
function hpDetail(top){
  const a=act(top.id);if(!a)return null;
  const can=related(a),p=prg(a.program),open=can&&a.status!=="cancelled"&&(a.published||a.kind==="draft");
  const calDraft=live&&a.kind==="draft"&&a.source==="calendar"&&a.status==="scheduled";
  if(top.seg===undefined)top.seg=a.kind==="agenda"?"0":"1";
  if(top.sel===undefined)top.sel=a.program||HPL.mirip(a.title,programs())?.id||"";
  const detAi=typeof hpAiFormBar==="function"?hpAiFormBar("detail",{can}):"";
  let b='<div class="hctx">'+hpDot(cv(a.unit))+hpU(a.unit)+'<span> · '+esc(UNAME[a.unit]||"")+'</span><button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button></div><h2 class="h2">'+esc(a.title)+'</h2><div class="hdet-top">'+hpStatusLine(a)+detAi+'</div>'+hpInfo(a,p);
  if(p&&!calDraft)b+=hpProgIndBox(p);
  if(a.meet==="pending")b+='<div class="hbox">Menyiapkan Google Meet. Undangan belum dikirim.</div>';
  if(a.meet==="failed")b+='<div class="hbox bad"><b>Google Meet gagal dibuat.</b> Agenda dan undangan belum diterbitkan.'+(can?'<div class="hrowr">'+hpAb("Coba lagi",'data-hmeet="retry"',true)+hpAb("Terbitkan tanpa Meet",'data-hmeet="skip"')+'</div>':'')+'</div>';
  if(open&&calDraft){
    const au=programs().find(x=>/^Audiensi/i.test(x.name));
    b+='<div class="hbox"><b>Undangan dari kalender Pusat Karir.</b> Dibuat pihak luar dan dicatat otomatis sebagai draf. Undangan asli tidak berubah dan tidak ada email ke pengundang.<label class="hzero"><input type="checkbox" id="to-agenda"> Tampilkan juga di Master Agenda (PIC unit menerima undangan email)</label><div class="hrowr">'+(au?hpAb("Catat sebagai Audiensi",'data-haud="'+esc(au.id)+'"',true):"")+hpAb("Abaikan undangan ini",'data-hact="d-abaikan"')+'</div></div>';
  }
  if(open&&a.published&&!calDraft){
    b+='<div class="hsep"></div><div class="hlbl">Masuk laporan program?</div><div class="seg2"><button type="button" data-hseg="1" aria-pressed="'+(top.seg==="1")+'">'+(top.seg==="1"?J.ok:"")+'Dilaporkan</button><button type="button" data-hseg="0" aria-pressed="'+(top.seg==="0")+'">'+(top.seg==="0"?J.ok:"")+'Agenda saja</button></div>';
    if(top.seg==="1")b+='<div class="hlbl">Hubungkan ke program</div>'+(a.program?"":hpSaran(a.title))+'<div role="radiogroup" aria-label="Program">'+hpProgCards(top.sel,"data-hsel")+'</div><button type="button" class="hlink" data-hact="program-dari">'+J.plus+'Buat program dari kegiatan ini</button>';
  }
  if(p&&a.kind==="report"&&a.status==="done"){
    const sums=p.indicators.filter(i=>i.method==="SUM");
    if(sums.length)b+='<div class="hbox"><b>Hasil tercatat</b>'+sums.map(i=>'<div class="hkv"><span>'+esc(i.name)+'</span><b>'+(a.results?.[i.id]==null?"belum diketahui":esc(fmt(a.results[i.id]))+" "+esc(i.measure))+'</b></div>').join("")+'</div>';
  }
  if(a.status==="done"){
    const KJ=globalThis.CEDC_KEGIATAN_JENIS;
    if(Array.isArray(a.fakultas)&&a.fakultas.length){
      b+='<div class="hbox"><b>Fakultas sasaran</b><div class="hchips wrap mt6">'+a.fakultas.map(k=>'<span class="hchip on" title="'+esc(KJ?.namaFakultas?.(k)||k)+'">'+esc(k)+'</span>').join("")+'</div><p class="hhint mt6">'+esc(a.fakultas.map(k=>KJ?.namaFakultas?.(k)||k).join(", "))+'</p></div>';
    }
    if(unit==="ANALIS"||a.unit===unit){
      const pes=Array.isArray(a.peserta)?a.peserta:[];
      if(pes.length){
        const norm=s=>KJ?.normalisasiInstansi?KJ.normalisasiInstansi(s):String(s||"").trim().toLowerCase().replace(/\s+/g," ");
        const uniq=new Set(pes.map(x=>norm(x.instansi)).filter(Boolean)).size;
        b+='<div class="hbox"><b>Peserta eksternal ('+pes.length+' orang, '+uniq+' instansi)</b><div class="hpes-det">'+pes.map(x=>'<div class="hpes-row"><b>'+esc(x.nama)+'</b><small>'+esc(x.instansi)+(x.jabatan?" · "+esc(x.jabatan):"")+'</small></div>').join("")+'</div></div>';
      }
      if(a.kendala)b+='<div class="hbox"><b>Kendala</b><p class="pre mt6">'+esc(a.kendala)+'</p></div>';
      if(a.tindakLanjut)b+='<div class="hbox"><b>Tindak lanjut</b><p class="pre mt6">'+esc(a.tindakLanjut)+'</p></div>';
    }
    const exObj=a.extras&&typeof a.extras==="object"?a.extras:{};
    const canPriv=isAdmin()||!!sess?.analyst||unit==="ANALIS"||a.unit===unit;
    const exEntries=Object.entries(exObj).filter(([fid,val])=>{
      if(val===null||val===undefined||String(val).trim()==="")return false;
      const def=pustakaById(fid);
      if(def?.is_private&&!canPriv)return false;
      return true;
    });
    if(exEntries.length){
      b+='<div class="hbox" data-hdetail-extras><b>Isian tambahan</b>'+exEntries.map(([fid,val])=>{
        const def=pustakaById(fid);
        const lbl=def?def.label:fid;
        const unitTxt=def?.field_type==="number"&&def.unit?" "+def.unit:"";
        const shown=typeof val==="number"?fmt(val)+unitTxt:String(val)+unitTxt;
        const isBlock=shown.includes("\n")||fid==="hasil_kesepakatan";
        if(isBlock){
          return '<div class="hkv col"><span>'+esc(lbl)+(def?.is_private?' <em class="hpriv">(privat)</em>':"")+'</span><p class="pre mt4">'+esc(shown)+'</p></div>';
        }
        return '<div class="hkv"><span>'+esc(lbl)+(def?.is_private?' <em class="hpriv">(privat)</em>':"")+'</span><b>'+esc(shown)+'</b></div>';
      }).join("")+'</div>';
    }
  }
  if(a.status==="cancelled")b+='<div class="hbox">Kegiatan ini dibatalkan.'+(a.published&&live&&(a.source!=="calendar"||a.eventId)?" Acaranya di Master Agenda ikut dibatalkan.":"")+'</div>';
  else if(can&&live&&a.published&&a.kind!=="draft"&&a.status==="scheduled")
    b+=top.cancel?'<div class="hbox bad"><b>Batalkan kegiatan ini?</b> Acara di Master Agenda ikut dibatalkan'+((a.guests||[]).length?" dan PIC unit tamu menerima email pembatalan":"")+'. Catatan kegiatan tetap ada dengan status Dibatalkan.<div class="hrowr">'+hpAb("Ya, batalkan",'data-hact="d-batal-ya"',true)+hpAb("Tidak jadi",'data-hact="d-batal-tidak"')+'</div></div>':'<div class="hrowl"><button type="button" class="hlink m" data-hact="d-ubah">'+J.pen+'Ubah kegiatan</button><button type="button" class="hlink m red" data-hact="d-batal">Batalkan kegiatan</button></div>';
  const canViewBukti=isAdmin()||!!sess?.analyst||unit==="ANALIS"||a.unit===unit;
  const canEditBukti=related(a)&&!!a.published&&a.status!=="cancelled"&&a.kind!=="draft";
  const hasBuktiContent=!!hpSafeDriveUrl(a.driveFolderUrl)||(Array.isArray(a.bukti)&&a.bukti.some(x=>x&&x.status!=="deleted"));
  if(canViewBukti&&(canEditBukti||hasBuktiContent)){
    const KJ=globalThis.CEDC_KEGIATAN_JENIS;
    const rawActType=(p&&(p.activityType||(KJ?.dariKatalog?KJ.dariKatalog(p.id):"")))||"";
    b+=hpBuktiCardHtml(a,rawActType,{mode:"detail",canEdit:canEditBukti});
  }
  return {body:b,foot:open&&!calDraft?hpDetailFoot(a,top):""};
}
// Buka formulir Buat kegiatan dalam mode ubah (dipakai tombol "Ubah kegiatan" dan bot). d = isian pengganti (boleh kosong).
function hpBukaUbah(a,d={}){
  const start=d.start||a.start,dur=Math.max(mins(a.end)-mins(a.start),15),end=d.end||(d.start?tstr(Math.min(mins(start)+dur,23*60+45)):a.end);
  hdraft={editId:a.id,title:d.title||a.title,day:d.day||a.day,start,end,location:d.location??a.location??"",notes:d.notes??a.notes??"",
    guests:(d.guests||a.guests||[]).filter(u=>tamuDari(a.unit).includes(u)),wantMeet:false,lapor:false,program:""};
  hpOpen("buat",null,true);
}
function hpDetailFoot(a,top){
  if(!a.published)return "";
  if(top.seg==="0")return a.kind!=="agenda"?hpBig("Simpan sebagai agenda saja",'data-hact="d-agenda"'):"";
  if(top.sel&&top.sel!==a.program)return hpBig(a.program?"Pindahkan ke program ini":"Hubungkan",'data-hact="d-link"');
  if(!top.sel&&a.kind!=="report")return hpBig("Tandai dilaporkan",'data-hact="d-report"');
  if(hpCanLapor(a))return hpBig("Lapor kegiatan",'data-hlapor="'+esc(a.id)+'"');
  if(a.kind==="report"&&a.program&&a.status==="done")return hpBig("Ubah hasil",'data-hlapor="'+esc(a.id)+'"',"tonal");
  return "";
}
const HPFAK_FB=[
  {kode:"FKKG",nama:"Fakultas Kedokteran dan Kedokteran Gigi"},
  {kode:"FIKES",nama:"Fakultas Ilmu Kesehatan"},
  {kode:"FKK",nama:"Fakultas Keperawatan dan Kebidanan"},
  {kode:"FH",nama:"Fakultas Hukum"},
  {kode:"FEB",nama:"Fakultas Ekonomi dan Bisnis"},
  {kode:"FBK",nama:"Fakultas Bahasa dan Komunikasi"},
  {kode:"FP",nama:"Fakultas Pertanian"},
  {kode:"FPsi",nama:"Fakultas Psikologi"},
  {kode:"FAST",nama:"Fakultas Sains dan Teknologi"}
];
function hpRapikanBernomor(raw){
  const lines=String(raw??"").replace(/\r\n?/g,"\n").split("\n").map(l=>l.replace(/\s+$/,""));
  while(lines.length&&(!lines[lines.length-1].trim()||/^\s*\d+\.\s*$/.test(lines[lines.length-1])))lines.pop();
  while(lines.length&&!lines[0].trim())lines.shift();
  if(lines.length===1&&/^\s*\d+\.\s*$/.test(lines[0]))return "";
  return lines.join("\n").trim();
}
function hpExtraFieldCard(fid,val,isPinned){
  const def=pustakaById(fid),CP=globalThis.CEDC_PUSTAKA;
  const label=def?def.label:fid,arch=!def||def.status==="archived";
  let ctrl="";
  if(arch){
    ctrl='<div class="hextra-ro"><span>'+esc(val===0?"0":String(val??""))+(def?.unit?" "+esc(def.unit):"")+'</span><small>Isian diarsipkan (hanya baca)</small></div>';
  }else if(def.field_type==="number"){
    ctrl='<div class="hextra-num"><span class="stp"><button type="button" data-hstep="-1" aria-label="Kurangi '+esc(label)+'">−</button><input data-hex-input="'+esc(fid)+'" type="number" min="0" step="any" inputmode="decimal" value="'+esc(val===null||val===undefined?"":String(val))+'" placeholder="-" aria-label="'+esc(label)+'"><button type="button" data-hstep="1" aria-label="Tambah '+esc(label)+'">+</button></span>'+(def.unit?'<span class="hextra-unit">'+esc(def.unit)+'</span>':"")+'</div>';
  }else if(def.field_type==="select"){
    const opts=Array.isArray(def.options)&&def.options.length?def.options:(CP?.normalisasiOpsi?CP.normalisasiOpsi(def.unit_or_options):String(def.unit_or_options||"").split(/\s*\|\s*/).filter(Boolean));
    const isMulti=CP?.adalahMultiSelect?CP.adalahMultiSelect(def):(fid!=="moda_pelaksanaan");
    const selList=CP?.uraiNilaiSelect?CP.uraiNilaiSelect(val,def):(String(val??"").trim()?[String(val).trim()]:[]);
    if(isMulti||opts.length<=6){
      const hint=isMulti?'<small class="hextra-hint">Bisa pilih lebih dari satu</small>':"";
      ctrl=hint+'<div class="hchips wrap hextra-opts">'+opts.map(o=>{const on=selList.includes(o);return '<button type="button" class="hchip'+(on?" on":"")+'" data-hex-opt="'+esc(fid)+'" data-hex-val="'+esc(o)+'" aria-pressed="'+on+'">'+(isMulti&&on?J.ok:"")+esc(o)+'</button>';}).join("")+'</div>';
    }else{
      ctrl='<label class="fl"><span class="lb">Pilih '+esc(label.toLowerCase())+'</span><select data-hex-input="'+esc(fid)+'" aria-label="'+esc(label)+'"><option value="">Pilih...</option>'+opts.map(o=>'<option value="'+esc(o)+'"'+(selList.includes(o)?" selected":"")+'>'+esc(o)+'</option>').join("")+'</select></label>';
    }
  }else{
    const isNum=CP?.adalahBernomor?CP.adalahBernomor(fid):(fid==="hasil_kesepakatan");
    if(isNum){
      const ph=def.placeholder||"Tulis poin utama";
      ctrl='<label class="fl"><span class="lb">'+esc(ph)+'</span><textarea data-hex-input="'+esc(fid)+'" data-hnum-list="1" maxlength="1000" rows="3" placeholder="1. '+esc(ph)+'">'+esc(val??"")+'</textarea></label>';
    }else{
      const ph=def.placeholder||def.unit_or_options||("Isi "+label.toLowerCase());
      ctrl='<label class="fl"><span class="lb">'+esc(def.placeholder||"Isian teks")+'</span><input data-hex-input="'+esc(fid)+'" maxlength="500" value="'+esc(val??"")+'" placeholder="'+esc(ph)+'"></label>';
    }
  }
  return '<div class="hextra-card" data-hex-row="'+esc(fid)+'"><div class="hextra-head"><b>'+esc(label)+'</b><div class="hextra-tags">'+(isPinned&&!arch?'<span class="hlab hextra-pin">Khusus program</span>':"")+(def?.is_private?'<span class="hlab hextra-priv">Privat</span>':"")+(arch?'<span class="hlab hextra-arch">(diarsipkan)</span>':"")+'</div>'+(!isPinned||arch?'<button type="button" class="hlink m red hpes-rm" data-hex-rm="'+esc(fid)+'">Hapus</button>':"")+'</div>'+ctrl+'</div>';
}
function hpExtraPickListHtml(top,p,actType){
  const CP=globalThis.CEDC_PUSTAKA,exclude=Array.isArray(top.extraOrder)?top.extraOrder:[];
  const groups=CP?.kelompokkanSaran?CP.kelompokkanSaran(db.pustaka||[],{programId:p.id,activityType:actType,activities:db.activities||[],programs:db.programs||[],excludeFieldIds:exclude,search:top.extraSearch||""}):[];
  if(!groups.length)return '<p class="hhint">Tidak ada isian yang cocok di pustaka. Gunakan tombol di bawah untuk mengusulkan isian baru.</p>';
  return groups.map(g=>'<div class="hextra-tier" data-htier="'+g.tier+'"><div class="hextra-tier-h">'+esc(g.label)+'</div>'+g.items.map(it=>{
    const meta=[CP?.LABEL_TIPE?.[it.field_type]||it.field_type,it.unit||(it.options?.length?it.options.slice(0,2).join(", ")+(it.options.length>2?"...":""):""),it.is_private?"Privat":""].filter(Boolean).join(" · ");
    return '<button type="button" class="hextra-opt" data-hex-add="'+esc(it.field_id)+'"><span class="bd"><b>'+esc(it.label)+'</b><small>'+esc(meta)+'</small></span><span class="hextra-add-tag">+ Tambah</span></button>';
  }).join("")+'</div>').join("");
}
function hpUsulanSubformHtml(top){
  const u=top.usulanDraft||{label:"",field_type:"number",unit_or_options:"",reason:"",is_private:false},t=u.field_type||"number";
  const detLbl=t==="number"?"Satuan (mis. orang, perusahaan)":t==="select"?"Pilihan (pisahkan dengan tanda | )":"Petunjuk isian (opsional)";
  const detPh=t==="number"?"Misalnya orang":t==="select"?"Misalnya Luring | Daring | Hibrida":"Misalnya Tulis ringkas";
  return '<div class="husulan-box" data-husulan-box><div class="hlbl m0">Usulkan isian baru ke Admin CEDC</div><p class="hhint m0">Usulan akan ditinjau Admin sebelum masuk ke pustaka aktif.</p>'+
    hpFl("Nama isian yang diusulkan",'<input data-husulan-label maxlength="90" value="'+esc(u.label||"")+'" placeholder="Misalnya Jumlah alumni hadir">')+
    hpFl("Tipe",'<select data-husulan-type aria-label="Tipe isian">'+[["number","Angka"],["select","Pilihan"],["text","Teks"]].map(([k,l])=>'<option value="'+k+'"'+(t===k?" selected":"")+'>'+l+'</option>').join("")+'</select>')+
    hpFl(detLbl,'<input data-husulan-unit maxlength="200" value="'+esc(u.unit_or_options||"")+'" placeholder="'+esc(detPh)+'">')+
    hpFl("Alasan singkat",'<textarea data-husulan-reason maxlength="300" rows="2" placeholder="Mengapa isian ini perlu ada di pustaka?">'+esc(u.reason||"")+'</textarea>')+
    '<label class="hzero"><input type="checkbox" data-husulan-priv'+(u.is_private?" checked":"")+'> Hanya untuk unit pemilik, Admin, dan Analis (privat)</label>'+
    '<p class="herr-in" id="hpUsulanErr" hidden></p>'+
    '<div class="hrowr"><button type="button" class="hab" data-hex-usulan-close>Batal</button><button type="button" class="hab f" data-hex-usulan-send>Kirim usulan</button></div></div>';
}
function hpSafeThumbUrl(u){
  const s=String(u||"").trim();
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s)?s:"";
}
function hpSafeDriveUrl(u){
  const s=String(u||"").trim();
  return /^https:\/\//i.test(s)?s:"";
}
function hpFormatBytes(n){
  const v=Number(n)||0;
  if(v<1024)return v+" B";
  if(v<1048576)return Math.max(1,Math.round(v/1024))+" KB";
  return (v/1048576).toFixed(1).replace(".",",")+" MB";
}
function hpB64Bytes(b64){
  if(!b64)return 0;
  const pad=b64.endsWith("==")?2:b64.endsWith("=")?1:0;
  return (b64.length*3)/4-pad;
}
function hpInferMime(file){
  let mime=String(file?.type||"").trim().toLowerCase().split(";")[0].trim();
  if(mime==="image/jpg")mime="image/jpeg";
  if(!mime&&file?.name){
    const ext=(String(file.name).split(".").pop()||"").toLowerCase();
    const map={pdf:"application/pdf",doc:"application/msword",docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",xls:"application/vnd.ms-excel",xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",ppt:"application/vnd.ms-powerpoint",pptx:"application/vnd.openxmlformats-officedocument.presentationml.presentation",txt:"text/plain",jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp"};
    mime=map[ext]||"";
  }
  return mime;
}
function hpReadFileDataUrl(file){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();
    r.onload=()=>resolve(String(r.result||""));
    r.onerror=()=>reject(new Error("Gagal membaca berkas dari perangkat."));
    r.readAsDataURL(file);
  });
}
async function hpLoadImgFile(file){
  if(typeof createImageBitmap==="function"){
    try{return await createImageBitmap(file);}catch(_){}
  }
  let url="";
  try{
    url=URL.createObjectURL(file);
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error("Berkas gambar tidak dapat dibuka."));
      img.src=url;
    });
  }catch(_){
    const dataUrl=await hpReadFileDataUrl(file);
    return await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error("Berkas gambar tidak dapat dibuka."));
      img.src=dataUrl;
    });
  }finally{
    if(url){try{URL.revokeObjectURL(url);}catch(_){}}
  }
}
async function hpKompresGambar(file,opts={}){
  if(!file)throw new Error("Pilih berkas gambar terlebih dahulu.");
  const category=String(opts.category||"foto").trim()||"foto";
  const mime=hpInferMime(file);
  if(!["image/jpeg","image/png","image/webp"].includes(mime)){
    throw new Error(category==="foto"?"Format foto harus JPG, PNG, atau WebP.":"Format gambar harus JPG, PNG, atau WebP.");
  }
  if(typeof file.size==="number"&&file.size<1)throw new Error("Berkas gambar kosong.");
  const img=await hpLoadImgFile(file);
  const w=img.naturalWidth||img.width||1,h=img.naturalHeight||img.height||1;
  const maxDim=Number(opts.maxDim)||1280;
  const scale=Math.min(1,maxDim/Math.max(w,h));
  const cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  const c=document.createElement("canvas");c.width=cw;c.height=ch;
  const ctx=c.getContext("2d");
  if(!ctx){if(typeof img.close==="function")try{img.close();}catch(_){}throw new Error("Peramban tidak mendukung pengolahan gambar.");}
  try{
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,cw,ch);
    ctx.drawImage(img,0,0,cw,ch);
  }finally{
    if(typeof img.close==="function")try{img.close();}catch(_){}
  }
  const BUK=globalThis.CEDC_BUKTI;
  const maxBytes=BUK?.MAX_SIZE_BYTES||10485760;
  const qInit=typeof opts.quality==="number"?opts.quality:0.74;
  let outUrl=c.toDataURL("image/jpeg",qInit);
  let dataBase64=outUrl.replace(/^data:[^,]*;base64,/i,"").replace(/\s+/g,"");
  let sizeBytes=hpB64Bytes(dataBase64);
  if(opts.stepdownBytes&&sizeBytes>opts.stepdownBytes&&typeof opts.stepdownQuality==="number"){
    outUrl=c.toDataURL("image/jpeg",opts.stepdownQuality);
    dataBase64=outUrl.replace(/^data:[^,]*;base64,/i,"").replace(/\s+/g,"");
    sizeBytes=hpB64Bytes(dataBase64);
  }else if(sizeBytes>maxBytes){
    outUrl=c.toDataURL("image/jpeg",0.62);
    dataBase64=outUrl.replace(/^data:[^,]*;base64,/i,"").replace(/\s+/g,"");
    sizeBytes=hpB64Bytes(dataBase64);
  }
  if(sizeBytes<1)throw new Error("Hasil pengolahan foto kosong.");
  if(sizeBytes>maxBytes)throw new Error(category==="foto"?"Ukuran foto melebihi batas maksimal 10 MB.":"Ukuran berkas melebihi batas maksimal 10 MB.");
  let thumbData="";
  if(opts.withThumb!==false){
    const maxThumb=BUK?.MAX_THUMB_CHARS||45000;
    const tScale=Math.min(1,180/Math.max(cw,ch));
    let tw=Math.max(1,Math.round(cw*tScale)),th=Math.max(1,Math.round(ch*tScale));
    const tc=document.createElement("canvas");tc.width=tw;tc.height=th;
    const tctx=tc.getContext("2d");
    if(tctx){
      tctx.fillStyle="#ffffff";tctx.fillRect(0,0,tw,th);
      tctx.drawImage(c,0,0,tw,th);
      thumbData=tc.toDataURL("image/jpeg",0.60);
      if(thumbData.length>maxThumb)thumbData=tc.toDataURL("image/jpeg",0.5);
      if(thumbData.length>maxThumb){
        tw=Math.max(1,Math.round(tw*0.7));th=Math.max(1,Math.round(th*0.7));
        tc.width=tw;tc.height=th;
        tctx.fillStyle="#ffffff";tctx.fillRect(0,0,tw,th);
        tctx.drawImage(c,0,0,tw,th);
        thumbData=tc.toDataURL("image/jpeg",0.5);
      }
      if(thumbData.length>maxThumb)thumbData="";
    }
  }
  const fbBase=category==="foto"?"foto":category;
  const base=String(file.name||fbBase+".jpg").replace(/\.[^.]+$/,"").trim()||fbBase;
  const fileName=(base.slice(0,156).trim()||fbBase)+".jpg";
  const item={category,fileName,mimeType:"image/jpeg",sizeBytes,dataBase64,thumbData};
  return BUK?.validasiUnggah?BUK.validasiUnggah(item,{requireData:true}):item;
}
async function hpKecilkanFoto(file){
  return hpKompresGambar(file,{
    category:"foto",
    maxDim:1280,
    quality:0.74,
    stepdownBytes:286720,
    stepdownQuality:0.62
  });
}
async function hpBacaBerkas(file,category){
  if(!file)throw new Error("Pilih berkas terlebih dahulu.");
  const cat=String(category||"").trim();
  if(cat==="foto")return hpKecilkanFoto(file);
  const BUK=globalThis.CEDC_BUKTI;
  if(!["notulen","dokumen"].includes(cat))throw new Error("Kategori bukti tidak valid.");
  const mime=hpInferMime(file);
  const allowed=BUK?.ALLOWED_MIME?.[cat];
  if(allowed&&!allowed.includes(mime)){
    throw new Error("Format berkas ("+(mime||"tidak dikenal")+") tidak diizinkan untuk kategori "+(BUK?.LABEL_KATEGORI?.[cat]||cat).toLowerCase()+".");
  }
  const maxBytes=BUK?.MAX_SIZE_BYTES||10485760;
  if(!file.size||file.size<1)throw new Error("Ukuran berkas bukti tidak boleh kosong.");
  const isImage=/^image\/(jpeg|png|webp)$/i.test(mime);
  if(isImage){
    return hpKompresGambar(file,{
      category:cat,
      maxDim:1600,
      quality:0.78
    });
  }
  if(file.size>maxBytes)throw new Error("Ukuran berkas melebihi batas maksimal 10 MB.");
  const dataUrl=await hpReadFileDataUrl(file);
  const dataBase64=String(dataUrl||"").replace(/^data:[^,]*;base64,/i,"").replace(/\s+/g,"");
  const sizeBytes=hpB64Bytes(dataBase64);
  if(sizeBytes<1)throw new Error("Ukuran berkas bukti tidak boleh kosong.");
  if(sizeBytes>maxBytes)throw new Error("Ukuran berkas melebihi batas maksimal 10 MB.");
  const item={category:cat,fileName:String(file.name||cat).trim()||cat,mimeType:mime,sizeBytes,dataBase64,thumbData:""};
  return BUK?.validasiUnggah?BUK.validasiUnggah(item,{requireData:true}):item;
}
function hpTentukanKategoriBerkas(file,rawActType,existingList){
  const mime=hpInferMime(file);
  const ext=(String(file?.name||"").split(".").pop()||"").toLowerCase();
  if(["image/jpeg","image/png","image/webp"].includes(mime)||["jpg","jpeg","png","webp"].includes(ext))return "foto";
  if(mime==="text/plain"||ext==="txt")return "notulen";
  const isPdfDoc=["application/pdf","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(mime)||["pdf","doc","docx"].includes(ext);
  if(isPdfDoc){
    const BUK=globalThis.CEDC_BUKTI;
    const act=String(rawActType||"").trim();
    const aturan=BUK?.aturanWajib?BUK.aturanWajib(act):null;
    const perluNotulen=aturan?aturan.wajib.some(w=>w.kategori==="notulen"):(act==="rapat"||act==="kunjungan");
    const notulenCount=(Array.isArray(existingList)?existingList:[]).filter(x=>x&&x.status!=="deleted"&&String(x.category||x.kategori||"").trim()==="notulen").length;
    if(perluNotulen&&notulenCount===0)return "notulen";
    return "dokumen";
  }
  return "dokumen";
}
function hpBuktiCardHtml(a,rawActType,opts={}){
  const mode=opts.mode==="detail"?"detail":"lapor",canEdit=!!opts.canEdit;
  const BUK=globalThis.CEDC_BUKTI;
  const list=(Array.isArray(a?.bukti)?a.bukti:[]).filter(x=>x&&x.status!=="deleted");
  const folderUrl=hpSafeDriveUrl(a?.driveFolderUrl);
  const aturan=BUK?.aturanWajib?BUK.aturanWajib(rawActType):{jenis:rawActType,wajib:[],opsional:true,label:"Tidak ada bukti wajib (opsional)"};
  const cek=BUK?.cekBuktiWajib?BUK.cekBuktiWajib(rawActType,list):{ok:true,wajib:[],kurang:[],counts:{},pesan:""};
  let badge="";
  if(mode==="lapor"||aturan.wajib.length){
    badge=aturan.wajib.length?(cek.ok?'<span class="hlab ok">Lengkap</span>':'<span class="hlab hp-bukti-kurang">Wajib belum lengkap</span>'):'<span class="hlab">Opsional</span>';
  }
  let checklist="";
  if(mode==="lapor"){
    if(aturan.wajib.length){
      checklist='<div class="hp-bukti-reqs">'+cek.wajib.map(w=>'<div class="hp-bukti-req" data-hbukti-cek="'+(w.terpenuhi?"ok":"kurang")+'">'+(w.terpenuhi?J.ok:'<span class="hp-bukti-dot" aria-hidden="true"></span>')+'<span>'+esc(w.label)+' ('+w.ada+'/'+w.min+')</span></div>').join("")+'</div>';
    }else{
      checklist='<p class="hhint m0" data-hbukti-cek="ok">Tidak ada bukti wajib (opsional). Anda tetap dapat melampirkan foto, notulen, atau dokumen.</p>';
    }
  }
  let gallery="";
  if(mode==="detail"){
    const gal=list.filter(b=>b.category==="foto").map(b=>({b,th:hpSafeThumbUrl(b.thumbData),u:hpSafeDriveUrl(b.driveUrl)})).filter(x=>x.th);
    if(gal.length){
      gallery='<div class="hp-bukti-gallery">'+gal.map(x=>{
        const img='<img src="'+x.th+'" alt="'+esc(x.b.fileName||"Foto kegiatan")+'">';
        return x.u?'<a class="hp-bukti-gal-item" href="'+esc(x.u)+'" target="_blank" rel="noopener" title="'+esc(x.b.fileName||"Buka foto")+'">'+img+'</a>':'<div class="hp-bukti-gal-item">'+img+'</div>';
      }).join("")+'</div>';
    }
  }
  const itemsHtml=list.length?list.map(b=>{
    const th=hpSafeThumbUrl(b.thumbData),url=hpSafeDriveUrl(b.driveUrl);
    const katLbl=BUK?.LABEL_KATEGORI?.[b.category]||b.category||"Bukti";
    const ext=(String(b.fileName||"").split(".").pop()||"").toLowerCase();
    const extTag=({pdf:"PDF",doc:"DOC",docx:"DOC",xls:"XLS",xlsx:"XLS",ppt:"PPT",pptx:"PPT",txt:"TXT"})[ext]||"";
    const badgeTxt=extTag||(b.category==="foto"?"Foto":b.category==="notulen"?"Not":"Dok");
    const sizeTxt=Number(b.sizeBytes)>0?hpFormatBytes(Number(b.sizeBytes)):"";
    return '<div class="hp-bukti-item" data-hbukti-id="'+esc(b.id||"")+'">'+(th?'<img class="hp-bukti-thumb" src="'+th+'" alt="'+esc(b.fileName||katLbl)+'">':'<span class="hp-bukti-badge">'+esc(badgeTxt)+'</span>')+'<span class="bd"><b title="'+esc(b.fileName||katLbl)+'">'+esc(b.fileName||katLbl)+'</b><small>'+esc(katLbl+(sizeTxt?" · "+sizeTxt:""))+'</small></span><span class="hp-bukti-item-acts">'+(url?'<a class="hab hp-bukti-open" href="'+esc(url)+'" target="_blank" rel="noopener">Buka</a>':"")+(canEdit&&b.id?'<button type="button" class="hlink m red hpes-rm" data-hbukti-rm="'+esc(b.id)+'">Hapus</button>':"")+'</span></div>';
  }).join(""):'<p class="hhint m0">Belum ada bukti yang diunggah.</p>';
  let acts="";
  if(canEdit){
    acts='<div class="hp-bukti-actions"><button type="button" class="hab hp-bukti-primary" data-hbukti-pick="campuran">+ Unggah berkas (bisa banyak)</button><button type="button" class="hab" data-hbukti-pick="foto">+ Unggah foto</button><button type="button" class="hab" data-hbukti-pick="notulen">+ Unggah notulen</button><button type="button" class="hab" data-hbukti-pick="dokumen">+ Unggah dokumen</button>'+
      '<input type="file" data-hbukti-file="campuran" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain" hidden>'+
      '<input type="file" data-hbukti-file="foto" multiple accept="image/jpeg,image/png,image/webp" hidden>'+
      '<input type="file" data-hbukti-file="notulen" multiple accept=".pdf,.doc,.docx,.txt,image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" hidden>'+
      '<input type="file" data-hbukti-file="dokumen" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation" hidden></div>'+
      '<div class="hp-bukti-busy" data-hbukti-busy role="status" aria-live="polite" hidden><div class="hp-bukti-busy-row"><span class="hp-spin" aria-hidden="true"></span><div class="hp-bukti-busy-bd"><b data-hbukti-busy-tx></b><small data-hbukti-busy-sub></small></div><span class="hp-bukti-pct" data-hbukti-busy-pct hidden></span></div><div class="hp-bukti-bar"><i data-hbukti-busy-bar></i></div></div>';
  }
  return '<div class="hp-bukti-card" data-hbukti-card'+(mode==="detail"?" data-hdetail-bukti":"")+' data-hbukti-act="'+esc(a?.id||"")+'" data-hbukti-mode="'+mode+'">'+
    '<div class="hp-bukti-head"><b>Bukti kegiatan</b>'+badge+(folderUrl?'<a class="hab hp-bukti-folder" data-hbukti-folder href="'+esc(folderUrl)+'" target="_blank" rel="noopener">Buka folder Drive</a>':"")+'</div>'+
    checklist+gallery+'<div class="hp-bukti-list" data-hbukti-list>'+itemsHtml+'</div>'+acts+'</div>';
}
function hpRefreshBuktiCard(actId){
  const a=act(actId);if(!a)return;
  const p=prg(a.program),KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const rawActType=(p&&(p.activityType||(KJ?.dariKatalog?KJ.dariKatalog(p.id):"")))||"";
  $$('[data-hbukti-card][data-hbukti-act="'+CSS.escape(actId)+'"]',hpRoot).forEach(card=>{
    const mode=card.dataset.hbuktiMode==="detail"?"detail":"lapor";
    const canEdit=mode==="lapor"?related(a):(related(a)&&!!a.published&&a.status!=="cancelled"&&a.kind!=="draft");
    card.outerHTML=hpBuktiCardHtml(a,rawActType,{mode,canEdit});
  });
  const BUK=globalThis.CEDC_BUKTI,err=$("#hpErr");
  if(err&&!err.hidden&&BUK?.cekBuktiWajib){
    const list=(Array.isArray(a.bukti)?a.bukti:[]).filter(x=>x&&x.status!=="deleted");
    if(BUK.cekBuktiWajib(rawActType,list).ok&&err.textContent.indexOf("Bukti kegiatan wajib")===0){err.hidden=true;err.textContent="";}
  }
}
function hpLapor(top){
  const a=act(top.id);if(!a||!related(a)||a.kind!=="report"||!a.program)return null;
  const p=prg(a.program);if(!p)return null;
  const KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const rawActType=(p&&(p.activityType||(KJ?.dariKatalog?KJ.dariKatalog(p.id):"")))||"";
  const actType=rawActType||"dokumen";
  const jenisInfo=KJ?.infoJenis?.(actType)||{kode:actType,label:({acara:"Acara dengan peserta",kunjungan:"Kunjungan atau audiensi",rapat:"Rapat atau koordinasi",layanan:"Layanan rutin",dokumen:"Pekerjaan dokumen atau sistem"})[actType]||actType,wajibEksternal:actType==="kunjungan",tampilFakultas:actType==="acara"||actType==="rapat",labelSaklar:actType==="rapat"?"Ada peserta di luar CEDC?":"Ada peserta eksternal?"};
  const pPinned=Array.isArray(p.pinnedFields)?p.pinnedFields:[];
  const activePinned=pPinned.filter(fid=>{const d=pustakaById(fid);return d&&d.status==="active";});
  const curExtras=a.extras&&typeof a.extras==="object"?a.extras:{};
  if(!top.status)top.status=a.status==="scheduled"?"done":a.status;
  if(top.kendala===undefined)top.kendala=a.kendala||"";
  if(top.tindakLanjut===undefined)top.tindakLanjut=a.tindakLanjut||"";
  if(!top._laporInit){
    top._laporInit=true;
    const validFaks=new Map((KJ?.FAKULTAS||HPFAK_FB).map(f=>[f.kode.toLowerCase(),f.kode]));
    const baseFak=Array.isArray(a.fakultas)?a.fakultas.map(k=>validFaks.get(String(k||"").trim().toLowerCase())).filter(Boolean):[];
    if(Array.isArray(top.fakultas)){
      const aiFak=top.fakultas.map(k=>validFaks.get(String(k||"").trim().toLowerCase())).filter(Boolean);
      top.fakultas=[...new Set([...baseFak,...aiFak])];
    }else top.fakultas=[...new Set(baseFak)];
    if(top.adaEksternal===undefined)top.adaEksternal=!!a.adaEksternal;
    else top.adaEksternal=!!(a.adaEksternal||top.adaEksternal);
    if(top.peserta===undefined)top.peserta=Array.isArray(a.peserta)?a.peserta.map(x=>({id:x.id||"",nama:x.nama||"",instansi:x.instansi||"",jabatan:x.jabatan||""})):[];
    const preExtras=top.extras&&typeof top.extras==="object"?top.extras:null;
    const mergedExtras={...curExtras};
    const ignoredExtras=[];
    if(preExtras){
      const entries=Array.isArray(preExtras)?preExtras.map(it=>it&&typeof it==="object"?[it.field_id||it.id,it.nilai!==undefined?it.nilai:it.value]:null).filter(Boolean):Object.entries(preExtras);
      entries.forEach(([rawFid,rawVal])=>{
        const fid=String(rawFid||"").trim();
        if(!fid||rawVal===null||rawVal===undefined||String(rawVal).trim()==="")return;
        const def=pustakaById(fid);
        if(!def||def.status!=="active"||def.is_private){
          if(!ignoredExtras.includes(fid))ignoredExtras.push(fid);
          return;
        }
        if(def.field_type==="number"){
          const n=Number(String(rawVal).replace(",","."));
          if(!Number.isFinite(n)||n<0)return;
          mergedExtras[def.field_id]=n;
        }else{
          mergedExtras[def.field_id]=String(rawVal).replace(/[\u2013\u2014]/g,"-").trim().slice(0,500);
        }
      });
    }
    top.extras=mergedExtras;
    if(!Array.isArray(top.extraOrder))top.extraOrder=[];
    activePinned.forEach(fid=>{if(!top.extraOrder.includes(fid))top.extraOrder.push(fid);if(top.extras[fid]===undefined)top.extras[fid]="";});
    Object.keys(mergedExtras).forEach(fid=>{const v=mergedExtras[fid];if(v===null||v===undefined||String(v).trim()==="")return;if(!top.extraOrder.includes(fid))top.extraOrder.push(fid);});
    if(ignoredExtras.length){
      const msgIgn="Isian "+ignoredExtras.join(", ")+" tidak dikenal atau bersifat privat sehingga diabaikan. Gunakan tombol Usulkan isian baru bila diperlukan.";
      top.botCatatan=top.botCatatan?(String(top.botCatatan)+" "+msgIgn):msgIgn;
    }
    if(typeof hpDrafLaporTerapkan==="function")hpDrafLaporTerapkan(top,a);
  }
  if(!Array.isArray(top.fakultas))top.fakultas=[];
  if(!top.extras||typeof top.extras!=="object")top.extras={};
  if(!Array.isArray(top.extraOrder))top.extraOrder=[];
  if(top.extraOpen===undefined)top.extraOpen=false;
  if(top.extraSearch===undefined)top.extraSearch="";
  if(top.usulanOpen===undefined)top.usulanOpen=false;
  if(top.usulanDraft===undefined)top.usulanDraft={label:"",field_type:"number",unit_or_options:"",reason:"",is_private:false};
  if(top.usulanMsg===undefined)top.usulanMsg="";
  const wajibEkst=!!jenisInfo.wajibEksternal,eksternalOn=wajibEkst||!!top.adaEksternal;
  if(eksternalOn&&!top.peserta.length)top.peserta.push({id:"",nama:"",instansi:"",jabatan:""});
  const hasFilledPeserta=Array.isArray(top.peserta)&&top.peserta.some(r=>String(r.nama||"").trim()||String(r.instansi||"").trim());
  const showEkstIngat=!hasFilledPeserta&&(top.botAdaEksternal||top.botDariAi)&&!!top.adaEksternal;
  const late=a.status==="scheduled"?HPL.dayDiff(a.day,today()):0,done=top.status==="done",sums=p.indicators.filter(i=>i.method==="SUM");
  const aiRec=top.aiRec&&typeof top.aiRec==="object"?top.aiRec:null;
  const aiTag=on=>on?' <span class="hp-ai-tag">Rekomendasi AI</span>':"";
  const laporAiBar=typeof hpAiFormBar==="function"?hpAiFormBar("lapor",{can:true}):"";
  let b='<div class="hctx">'+(a.status==="done"?'<span class="hck ok sm">'+J.ok+'</span>':hpDot("","rg big"))+'<span>'+esc(hpWhen(a))+(late>0?' · <em class="late">lewat '+late+' hari</em>':'')+'</span><button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button></div><h2 class="h2">'+esc(a.title)+'</h2><p class="hsub m0">Program: '+esc(p.name)+'</p><div class="hmeta mt4"><span class="hlab jenis">'+esc(jenisInfo.label)+'</span></div>';
  if(laporAiBar)b+=laporAiBar;
  if(top.aiBanner)b+='<div class="hbox hp-ai-banner" data-hbot-banner role="status">'+J.tanya+'<span>'+esc(String(top.aiBanner).replace(/[\u2013\u2014]/g,"-"))+'</span></div>';
  if(typeof hpDrafBannerHtml==="function")b+=hpDrafBannerHtml("lapor",top);
  if(top.botCatatan)b+='<div class="hbox hp-ai-note" data-hbot-catatan role="status">'+J.info+'<span>'+esc(String(top.botCatatan).replace(/[\u2013\u2014]/g,"-"))+'</span></div>';
  b+='<form id="hpLap" data-hform="lapor" data-id="'+esc(a.id)+'"><input type="hidden" name="status" value="'+top.status+'"><div class="hlbl">Status pelaksanaan'+aiTag(aiRec?.status)+'</div><div class="seg2 three">'+Object.entries(statuses).sort((x,y)=>["done","scheduled","cancelled"].indexOf(x[0])-["done","scheduled","cancelled"].indexOf(y[0])).map(([k,l])=>'<button type="button" data-hstat="'+k+'" aria-pressed="'+(top.status===k)+'"'+(k==="done"?' class="okc"':'')+'>'+(top.status===k?J.ok:"")+l+'</button>').join("")+'</div>';
  const v=top.actual||a.actual||(a.day>today()?today():a.day);
  b+='<div'+(done?"":" hidden")+' id="hpLapDone">'+hpFl("Tanggal pelaksanaan",'<span class="v" data-hshow="actual">'+esc(HARI[dow(v)]+", "+dnum(v)+" "+BULAN[mnum(v)]+" "+v.slice(0,4))+'</span>'+J.cal+'<input class="ov" type="date" name="actual" value="'+esc(v)+'" max="'+today()+'" aria-label="Tanggal pelaksanaan">',"cal");
  if(sums.length)b+='<div class="hlbl">Hasil untuk laporan program</div>'+sums.map(i=>{const val=top.vals?.[i.id]??a.results?.[i.id]??"",def=String(i.definition||"").trim(),isRec=!!(aiRec?.vals&&aiRec.vals.includes(i.id));return '<div class="hnum'+(isRec?" hp-ai-rec":"")+'"><span class="bd"><b>'+esc(i.name)+aiTag(isRec)+'</b>'+(def?'<p class="harti">'+esc(def)+'</p>':"")+'<small>'+esc(i.measure)+(val===""?" · belum diketahui":"")+'</small></span><span class="stp"><button type="button" data-hstep="-1" aria-label="Kurangi">−</button><input name="'+esc(i.id)+'" type="number" min="0" step="any" inputmode="decimal" value="'+esc(val)+'" placeholder="-" aria-label="'+esc(i.name)+'"><button type="button" data-hstep="1" aria-label="Tambah">+</button></span></div>';}).join("")+'<p class="hhint">'+J.info+'Biarkan kosong bila belum tahu. Isi 0 hanya jika memang nol.</p>';
  else b+='<p class="hhint">'+J.info+(p.indicators.some(i=>i.method==="COUNT")?'Program ini dihitung otomatis dari jumlah kegiatan terlaksana; tidak ada angka yang perlu diisi.':'Program ini tidak memerlukan angka per kegiatan; capaian diisi di Laporan bulanan.')+'</p>';
  b+=hpBuktiCardHtml(a,rawActType,{mode:"lapor",canEdit:true});
  if(jenisInfo.tampilFakultas||p.id==="CARU-P03"||(Array.isArray(top.fakultas)&&top.fakultas.length)){
    const faks=KJ?.FAKULTAS||HPFAK_FB,selFaks=Array.isArray(top.fakultas)?top.fakultas:[];
    const fakNames=selFaks.map(k=>faks.find(f=>f.kode===k)?.nama||KJ?.namaFakultas?.(k)||k);
    const fakRec=!!(aiRec?.fakultas&&aiRec.fakultas.length);
    b+='<div class="hlbl">Fakultas sasaran <span class="hopt">(opsional)</span>'+aiTag(fakRec)+'</div><div class="hchips wrap hfak-wrap'+(fakRec?" hp-ai-rec":"")+'">'+
      faks.map(f=>{const on=selFaks.includes(f.kode);return '<button type="button" class="hchip'+(on?" on":"")+'" data-hfak="'+esc(f.kode)+'" aria-pressed="'+on+'" title="'+esc(f.nama)+'">'+esc(f.kode)+'</button>';}).join("")+
      '</div><p class="hhint" id="hpFakHint">'+(fakNames.length?esc(fakNames.join(", ")):"Belum ada fakultas dipilih.")+'</p>';
  }
  const pesRec=!!(aiRec?.peserta);
  if(wajibEkst){
    b+='<div class="hlbl hpes-h"><span>Peserta eksternal'+aiTag(pesRec)+'</span><span class="hwajib">Wajib min. 1</span></div><p class="hhint m0">Minimal 1 peserta eksternal (nama lengkap dan instansi) wajib diisi sebelum ditandai Terlaksana.</p>';
  }else{
    b+='<label class="htog"><span>'+esc(jenisInfo.labelSaklar||"Ada peserta eksternal?")+aiTag(pesRec)+'</span><input type="checkbox" data-hekst-tog'+(top.adaEksternal?" checked":"")+'><i aria-hidden="true"></i></label>';
  }
  if(eksternalOn){
    if(showEkstIngat)b+='<div class="hbox hp-ai-remind" data-hbot-eksternal-ingat role="status">'+J.info+'<span><b>Pengingat peserta eksternal:</b> Sebutkan nama dan instansi peserta eksternal ke AI atau isi/tempel langsung sebelum menekan Simpan hasil.</span></div>';
    b+='<div class="hpes-list'+(pesRec?" hp-ai-rec-wrap":"")+'">'+top.peserta.map((r,idx)=>'<div class="hpes-card'+(pesRec?" hp-ai-rec":"")+'" data-hpes-idx="'+idx+'"><div class="hpes-top"><b>Peserta '+(idx+1)+'</b><button type="button" class="hlink m red hpes-rm" data-hpes-rm="'+idx+'">Hapus</button></div><div class="hpes-grid">'+
      hpFl("Nama lengkap (wajib)",'<input data-hpes-f="nama" data-hpes-idx="'+idx+'" maxlength="120" value="'+esc(r.nama)+'" placeholder="Misalnya Budi Santoso">')+
      hpFl("Instansi / Perusahaan (wajib)",'<input data-hpes-f="instansi" data-hpes-idx="'+idx+'" maxlength="150" value="'+esc(r.instansi)+'" placeholder="Misalnya PT Telkom Indonesia">')+
      hpFl("Jabatan (opsional)",'<input data-hpes-f="jabatan" data-hpes-idx="'+idx+'" maxlength="100" value="'+esc(r.jabatan)+'" placeholder="Misalnya Manajer HRD">')+
      '</div></div>').join("")+'</div>';
    b+='<div class="hpes-acts"><button type="button" class="hab" data-hpes-add>+ Tambah peserta</button><button type="button" class="hab" data-hpes-tempel>Tempel daftar</button></div>';
    if(top.tempelOpen){
      const tBusy=!!top.tempelBusy;
      b+='<div class="htempel"><div class="hlbl m0">Tempel daftar peserta</div><p class="hhint m0">Bisa langsung tempel pesan WhatsApp, catatan rapat, atau daftar bebas. AI merapikan nama, instansi, dan jabatan otomatis tanpa menyimpan nomor HP atau email.</p><textarea class="hta" data-htempel-teks rows="4"'+(tBusy?' disabled':'')+' placeholder="Contoh bebas dari WhatsApp:&#10;1. Pak Budi Santoso dari PT Telkom, beliau HR Manager&#10;2. Siti Aminah (Bank Mandiri / Rekruter)">'+esc(top.tempelTeks||"")+'</textarea><div class="hrowr"><button type="button" class="hab" data-hpes-tutup'+(tBusy?' disabled':'')+'>Batal</button><button type="button" class="hab f'+(tBusy?' is-busy':'')+'" data-hpes-masuk'+(tBusy?' disabled aria-busy="true"':'')+'>'+(tBusy?'<span class="hp-spin" aria-hidden="true"></span><span>Merapikan daftar...</span>':'Rapikan &amp; masukkan')+'</button></div></div>';
    }
  }
  const extRec=!!(aiRec?.extras&&aiRec.extras.length);
  b+='<div class="hlbl">Isian tambahan kegiatan <span class="hopt">(opsional)</span>'+aiTag(extRec)+'</div>';
  if(top.extraOrder.length)b+='<div class="hextra-list'+(extRec?" hp-ai-rec-wrap":"")+'">'+top.extraOrder.map(fid=>hpExtraFieldCard(fid,top.extras[fid],activePinned.includes(fid))).join("")+'</div>';
  else b+='<p class="hhint m0">Belum ada isian tambahan. Pilih dari pustaka jika perlu mencatat rincian tambahan.</p>';
  b+='<div class="hextra-acts"><button type="button" class="hab" data-hex-pick-open>'+(top.extraOpen?"Tutup pustaka isian":"+ Tambah isian")+'</button></div>';
  if(top.usulanMsg)b+='<div class="hbox hextra-ok" id="hpUsulanDone" role="status">'+esc(top.usulanMsg)+'</div>';
  if(top.extraOpen){
    b+='<div class="hextra-pick"><div class="hextra-pick-top"><b>Pilih dari pustaka isian</b><button type="button" class="hib" data-hex-pick-open aria-label="Tutup pemilih isian">'+J.x+'</button></div>'+
      hpFl("Cari isian",'<input type="search" id="hpExtraSearch" data-hex-search value="'+esc(top.extraSearch||"")+'" placeholder="Cari nama isian, mis. perusahaan, media" autocomplete="off">')+
      '<div id="hpExtraPickList">'+hpExtraPickListHtml(top,p,actType)+'</div>'+
      '<div class="hextra-pick-foot"><button type="button" class="hlink" data-hex-usulan-open>'+J.plus+'Usulkan isian baru</button></div>'+
      (top.usulanOpen?hpUsulanSubformHtml(top):"")+
      '</div>';
  }
  const kenRec=!!(aiRec?.kendala),tlRec=!!(aiRec?.tindakLanjut);
  b+='<div class="hlbl">Catatan tindak lanjut kegiatan'+aiTag(kenRec||tlRec)+'</div>';
  b+=hpFl("Kendala (opsional)",'<textarea name="kendala" data-hnum-list="1" maxlength="1000" rows="3" placeholder="1. Catat kendala pelaksanaan bila ada">'+esc(top.kendala)+'</textarea>',kenRec?"hp-ai-rec":"");
  b+=hpFl("Tindak lanjut (opsional)",'<textarea name="tindakLanjut" data-hnum-list="1" maxlength="1000" rows="3" placeholder="1. Catat rencana tindak lanjut bila ada">'+esc(top.tindakLanjut)+'</textarea>',tlRec?"hp-ai-rec":"");
  b+='</div></form>';
  return {body:b,foot:hpBig("Simpan hasil",'data-hsubmit="lapor"')};
}
async function hpSaveLapor(form){
  const top=hpTop();if(top)hpLaporSync(top);
  const d=new FormData(form),original=act(form.dataset.id),status=d.get("status");
  let extra;
  if(status==="done"){
    const p=prg(original.program),KJ=globalThis.CEDC_KEGIATAN_JENIS,BUK=globalThis.CEDC_BUKTI;
    const rawActType=(p&&(p.activityType||(KJ?.dariKatalog?KJ.dariKatalog(p.id):"")))||"";
    const actType=rawActType||"dokumen";
    const currentBukti=(Array.isArray(original.bukti)?original.bukti:[]).filter(x=>x&&x.status!=="deleted");
    if(original.status!=="done"&&BUK?.cekBuktiWajib){
      const cekBukti=BUK.cekBuktiWajib(rawActType,currentBukti);
      if(!cekBukti.ok)throw new Error("Bukti kegiatan wajib belum lengkap: "+cekBukti.pesan);
    }
    const wajibEkst=actType==="kunjungan",adaEksternal=wajibEkst?true:!!top?.adaEksternal;
    const pesertaRaw=(top?.peserta||[]).map(r=>({
      id:r.id||"",
      nama:String(r.nama||"").trim(),
      instansi:String(r.instansi||"").trim(),
      jabatan:String(r.jabatan||"").trim()
    })).filter(r=>r.nama||r.instansi||r.jabatan);
    for(const r of pesertaRaw){
      if(!r.nama||!r.instansi)throw new Error("Setiap peserta eksternal wajib memiliki nama lengkap dan instansi.");
    }
    if((wajibEkst||adaEksternal)&&pesertaRaw.length<1){
      throw new Error("Minimal 1 peserta eksternal (nama lengkap dan instansi) wajib diisi sebelum kegiatan ditandai Terlaksana.");
    }
    const extras={};
    (top?.extraOrder||[]).forEach(fid=>{
      const val=top?.extras?.[fid];
      if(val===null||val===undefined||String(val).trim()==="")return;
      const def=pustakaById(fid);
      if(def?.field_type==="number"){
        const n=Number(val);
        if(!Number.isFinite(n)||n<0)throw new Error('Isian "'+String(def.label||fid)+'" harus berupa angka nol atau lebih.');
        extras[fid]=n;
      }else{
        const CP=globalThis.CEDC_PUSTAKA;
        const isNum=CP?.adalahBernomor?CP.adalahBernomor(fid):(fid==="hasil_kesepakatan");
        const cleanTxt=isNum?hpRapikanBernomor(val).slice(0,1000):String(val).trim().slice(0,500);
        if(cleanTxt)extras[fid]=cleanTxt;
      }
    });
    extra={
      kendala:hpRapikanBernomor(d.get("kendala")??top?.kendala??"").slice(0,1000),
      tindakLanjut:hpRapikanBernomor(d.get("tindakLanjut")??top?.tindakLanjut??"").slice(0,1000),
      fakultas:Array.isArray(top?.fakultas)?[...top.fakultas]:[],
      adaEksternal,
      peserta:adaEksternal?pesertaRaw:[],
      extras,
      bukti:currentBukti
    };
  }else{
    extra={
      kendala:original.kendala||"",
      tindakLanjut:original.tindakLanjut||"",
      fakultas:Array.isArray(original.fakultas)?[...original.fakultas]:[],
      adaEksternal:!!original.adaEksternal,
      peserta:Array.isArray(original.peserta)?original.peserta.map(x=>({...x})):[],
      extras:original.extras&&typeof original.extras==="object"?{...original.extras}:{},
      bukti:Array.isArray(original.bukti)?original.bukti.map(x=>({...x})):[]
    };
  }
  const a=m.recordResult(db,unit,{...original},status,d.get("actual"),Object.fromEntries(d),extra);
  await persist("activity",a);if(typeof hpDrafHapus==="function")hpDrafHapus("lapor",a.id);Object.assign(original,a);save();tnyCatatKegiatan(original,a.status==="done"?"dilaporkan terlaksana":a.status==="cancelled"?"dicatat batal":"statusnya disimpan");
  hpBack(1);snack(a.status==="done"?"Hasil tersimpan. Status: Terlaksana.":a.status==="cancelled"?"Kegiatan dicatat dibatalkan.":"Status kegiatan tersimpan.");
}

// ===== hp/07b_draf.js
// Versi HP: draf lokal otomatis (localStorage, TTL 7 hari, khusus akun aktif) untuk Lapor kegiatan dan Lengkapi laporan.
// (c) CEDC UNPRI. Aman di mode privat atau saat penyimpanan penuh.
const HP_DRAF_PREFIX="cedc-draft:",HP_DRAF_TTL=604800000;
const hpDrafTimers=Object.create(null);

function hpDrafEmail(){
  return String(sess?.email||"lokal").trim().toLowerCase()||"lokal";
}
function hpDrafKunci(kind,id){
  return HP_DRAF_PREFIX+String(kind||"")+":"+String(id||"");
}
function hpDrafBaca(kind,id){
  if(!kind||!id)return null;
  const key=hpDrafKunci(kind,id);
  let text=null;
  try{text=localStorage.getItem(key);}catch{return null;}
  if(!text)return null;
  let obj=null;
  try{obj=JSON.parse(text);}catch{
    try{localStorage.removeItem(key);}catch{}
    return null;
  }
  const now=Date.now();
  if(!obj||obj.v!==1||!obj.data||typeof obj.data!=="object"||typeof obj.at!=="number"||obj.at>now+60000||now-obj.at>HP_DRAF_TTL){
    try{localStorage.removeItem(key);}catch{}
    return null;
  }
  const savedEmail=String(obj.email||"").trim().toLowerCase();
  if(savedEmail!==hpDrafEmail())return null;
  return {v:1,email:savedEmail,at:obj.at,data:obj.data};
}
function hpDrafTulis(kind,id,data){
  if(!kind||!id||!data||typeof data!=="object")return false;
  const key=hpDrafKunci(kind,id);
  try{
    localStorage.setItem(key,JSON.stringify({v:1,email:hpDrafEmail(),at:Date.now(),data}));
    return true;
  }catch{
    return false;
  }
}
function hpDrafHapus(kind,id){
  if(!kind||!id)return;
  const key=hpDrafKunci(kind,id);
  if(hpDrafTimers[key]){clearTimeout(hpDrafTimers[key]);delete hpDrafTimers[key];}
  try{localStorage.removeItem(key);}catch{}
}
function hpDrafHapusSemua(){
  Object.keys(hpDrafTimers).forEach(k=>{clearTimeout(hpDrafTimers[k]);delete hpDrafTimers[k];});
  try{
    const keys=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(k&&k.startsWith(HP_DRAF_PREFIX))keys.push(k);
    }
    keys.forEach(k=>localStorage.removeItem(k));
  }catch{}
}
function hpDrafSalinPeserta(arr){
  if(!Array.isArray(arr))return [];
  return arr.filter(x=>x&&typeof x==="object").map(x=>({
    id:String(x.id||""),
    nama:String(x.nama||""),
    instansi:String(x.instansi||""),
    jabatan:String(x.jabatan||"")
  }));
}
function hpDrafMapSama(a,b){
  const ka=Object.keys(a||{}).filter(k=>a[k]!==undefined&&a[k]!==null&&String(a[k]).trim()!=="");
  const kb=Object.keys(b||{}).filter(k=>b[k]!==undefined&&b[k]!==null&&String(b[k]).trim()!=="");
  if(ka.length!==kb.length)return false;
  return ka.every(k=>String(a[k]).trim()===String(b[k]).trim());
}
function hpDrafBedaLapor(d,a){
  if(!d||!a)return false;
  const baseStatus=a.status==="scheduled"?"done":a.status;
  if(d.status&&["done","scheduled","cancelled"].includes(d.status)&&d.status!==baseStatus)return true;
  const baseActual=a.actual||(a.day>today()?today():a.day);
  if(typeof d.actual==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.actual)&&d.actual!==baseActual)return true;
  if(typeof d.kendala==="string"&&d.kendala.trim()!==String(a.kendala||"").trim())return true;
  if(typeof d.tindakLanjut==="string"&&d.tindakLanjut.trim()!==String(a.tindakLanjut||"").trim())return true;
  if(Array.isArray(d.fakultas)){
    const fd=[...new Set(d.fakultas.map(x=>String(x||"").trim()).filter(Boolean))].sort().join("|");
    const fa=[...new Set((Array.isArray(a.fakultas)?a.fakultas:[]).map(x=>String(x||"").trim()).filter(Boolean))].sort().join("|");
    if(fd!==fa)return true;
  }
  if(typeof d.adaEksternal==="boolean"&&d.adaEksternal!==!!a.adaEksternal)return true;
  if(Array.isArray(d.peserta)){
    const norm=arr=>hpDrafSalinPeserta(arr).filter(r=>r.nama.trim()||r.instansi.trim()||r.jabatan.trim()).map(r=>[r.nama.trim(),r.instansi.trim(),r.jabatan.trim()].join("\u0001")).join("\u0002");
    if(norm(d.peserta)!==norm(a.peserta))return true;
  }
  if(d.vals&&typeof d.vals==="object"&&!hpDrafMapSama(d.vals,a.results||{}))return true;
  if(d.extras&&typeof d.extras==="object"&&!hpDrafMapSama(d.extras,a.extras||{}))return true;
  return false;
}
function hpDrafSnapshotLapor(top){
  return {
    status:String(top.status||""),
    actual:String(top.actual||""),
    vals:top.vals&&typeof top.vals==="object"?{...top.vals}:{},
    kendala:typeof top.kendala==="string"?top.kendala:"",
    tindakLanjut:typeof top.tindakLanjut==="string"?top.tindakLanjut:"",
    fakultas:Array.isArray(top.fakultas)?[...new Set(top.fakultas.filter(x=>typeof x==="string"&&x.trim()))]:[],
    adaEksternal:!!top.adaEksternal,
    peserta:hpDrafSalinPeserta(top.peserta),
    extras:top.extras&&typeof top.extras==="object"?{...top.extras}:{},
    extraOrder:Array.isArray(top.extraOrder)?[...new Set(top.extraOrder.filter(x=>typeof x==="string"&&x.trim()))]:[]
  };
}
function hpDrafLaporJadwal(top){
  if(!top||top._drafSkip||!top.id)return;
  const id=top.id,key=hpDrafKunci("lapor",id);
  const snap=hpDrafSnapshotLapor(top);
  if(hpDrafTimers[key])clearTimeout(hpDrafTimers[key]);
  hpDrafTimers[key]=setTimeout(()=>{
    delete hpDrafTimers[key];
    if(top._drafSkip)return;
    const a=typeof act==="function"?act(id):null;
    if(a&&!hpDrafBedaLapor(snap,a)){
      try{localStorage.removeItem(key);}catch{}
      return;
    }
    hpDrafTulis("lapor",id,snap);
  },250);
}
function hpDrafLaporTerapkan(top,a){
  if(!top||!a||top.botDariAi)return false;
  const saved=hpDrafBaca("lapor",a.id);
  if(!saved?.data)return false;
  const d=saved.data;
  if(!hpDrafBedaLapor(d,a))return false;
  if(d.status&&["done","scheduled","cancelled"].includes(d.status))top.status=d.status;
  if(typeof d.actual==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d.actual))top.actual=d.actual;
  if(d.vals&&typeof d.vals==="object")top.vals={...d.vals};
  if(typeof d.kendala==="string")top.kendala=d.kendala;
  if(typeof d.tindakLanjut==="string")top.tindakLanjut=d.tindakLanjut;
  if(Array.isArray(d.fakultas))top.fakultas=[...new Set(d.fakultas.filter(x=>typeof x==="string"&&x.trim()))];
  if(typeof d.adaEksternal==="boolean")top.adaEksternal=d.adaEksternal;
  if(Array.isArray(d.peserta))top.peserta=hpDrafSalinPeserta(d.peserta);
  if(d.extras&&typeof d.extras==="object")top.extras={...d.extras};
  if(Array.isArray(d.extraOrder))top.extraOrder=[...new Set(d.extraOrder.filter(x=>typeof x==="string"&&x.trim()))];
  top.drafPulih=true;
  top.drafWaktu=saved.at;
  return true;
}
function hpDrafLaporanKumpul(form){
  const inputs={};
  if(!form)return inputs;
  $$("input[name],textarea[name]",form).forEach(el=>{
    if(el.disabled||el.readOnly)return;
    const n=el.name||"";
    if(n==="notes"||n.startsWith("target-")||n.startsWith("actual-")||n.startsWith("stage-")||n.startsWith("zero-")){
      inputs[n]=el.type==="checkbox"?!!el.checked:String(el.value??"");
    }
  });
  return inputs;
}
function hpDrafBedaLaporan(draft,r){
  const inp=draft?.inputs;
  if(!inp||typeof inp!=="object")return false;
  const vals=r?.values&&typeof r.values==="object"?r.values:{};
  return Object.keys(inp).some(k=>{
    if(k==="notes")return String(inp[k]??"")!==String(r?.notes??"");
    if(k.startsWith("target-")){const id=k.slice(7);return String(inp[k]??"")!==String(vals[id]?.target??"");}
    if(k.startsWith("actual-")){const id=k.slice(7);return String(inp[k]??"")!==String(vals[id]?.actual??"");}
    if(k.startsWith("stage-")){const id=k.slice(6);return String(inp[k]??"")!==String(vals[id]?.stage??"");}
    if(k.startsWith("zero-")){const id=k.slice(5);return !!inp[k]!==!!vals[id]?.noActivity;}
    return false;
  });
}
function hpDrafLaporanJadwal(form){
  if(!form||!form.dataset?.id||!form.dataset?.mo)return;
  const id=form.dataset.id+"@"+form.dataset.mo,key=hpDrafKunci("laporan",id);
  const inputs=hpDrafLaporanKumpul(form);
  if(hpDrafTimers[key])clearTimeout(hpDrafTimers[key]);
  hpDrafTimers[key]=setTimeout(()=>{
    delete hpDrafTimers[key];
    const p=typeof prg==="function"?prg(form.dataset.id):null;
    const r=p&&typeof reportOf==="function"?reportOf(p,form.dataset.mo):null;
    if(!hpDrafBedaLaporan({inputs},r)){
      try{localStorage.removeItem(key);}catch{}
      return;
    }
    hpDrafTulis("laporan",id,{inputs});
  },250);
}
function hpDrafLaporanTerapkan(top,p,mo,r){
  if(!top||!p||!mo)return false;
  if(top._repDraft){top.drafPulih=true;return true;}
  const saved=hpDrafBaca("laporan",p.id+"@"+mo);
  if(!saved?.data)return false;
  if(!hpDrafBedaLaporan(saved.data,r))return false;
  top._repDraft=saved.data;
  top.drafPulih=true;
  top.drafWaktu=saved.at;
  return true;
}
function hpDrafBannerHtml(kind,top){
  if(!top?.drafPulih)return "";
  return '<div class="hp-draf-bar" data-hdraf-bar role="status"><span class="hp-draf-tx"><b>Draf tersimpan dipulihkan.</b> Isian sebelumnya yang belum tersimpan otomatis dikembalikan.</span><button type="button" class="hab hp-draf-btn" data-hdraf-buang="'+esc(kind)+'">Buang draf</button></div>';
}
function hpDrafBuangKlik(btn,top){
  if(!top)return;
  const kind=String(btn?.dataset?.hdrafBuang||"").trim()||(top.o==="lengkapi"?"laporan":"lapor");
  if(kind==="lapor"){
    hpDrafHapus("lapor",top.id);
    delete top.status;delete top.actual;delete top.vals;delete top.kendala;delete top.tindakLanjut;
    delete top.fakultas;delete top.adaEksternal;delete top.peserta;delete top.extras;delete top.extraOrder;
    delete top._laporInit;
  }else{
    hpDrafHapus("laporan",top.id+"@"+(top.m||hs.m));
    delete top._repDraft;
  }
  top.drafPulih=false;
  delete top.drafWaktu;
  top._aiForce=true;
  hpOverlay();
  snack("Draf lokal dibuang.");
}

// ===== hp/08_akun_cari.js
// Versi HP: lembar Akun (ganti unit, bantuan, tampilan web) dan halaman Cari. (c) CEDC UNPRI.
// Isi akun bersama HP dan web (rujukan web final): kepala, "Lihat sebagai", Kelola akun Google, Keluar.
function akunInti(tutup){
  const opts=[...unitSel.options].map(o=>o.value),kepala=opts.length===1&&opts[0]==="ANALIS";
  const nama=sess?.name||(sess?.email||"Mode lokal").split("@")[0];
  let b='<div class="hakun">'+hpAva("lg")+'<span><b>'+esc(nama)+'</b><small>'+esc(kepala?"Kepala CEDC · semua unit":(sess?.email||"Data contoh di browser ini"))+'</small></span>'+(tutup?'<button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button>':'')+'</div>';
  b+='<div class="hsec"><span>Lihat sebagai</span></div><div role="radiogroup" aria-label="Lihat sebagai">';
  b+=opts.map(u=>'<button type="button" class="hsee'+(u===unit?" on":"")+'" data-hunitsel="'+u+'" role="radio" aria-checked="'+(u===unit)+'">'+(u==="ANALIS"?'<span class="gi">'+J.grid+'</span>':hpDot(cv(u)))+'<span class="bd"><b>'+(u==="ANALIS"?"Semua unit":u)+'</b><small>'+esc(u==="ANALIS"?(kepala?"Semua unit · satu-satunya tampilan":"Semua unit · baca saja"):(opts.length>2||u==="CEDC"?(UNAME[u]||""):"Unit Anda · agenda dan laporan "+u))+'</small></span>'+(u===unit?J.ok:"")+'</button>').join("");
  const app=live&&AWAL_APP.app&&AWAL_APP.aktif;// v15: di aplikasi terpasang, ganti akun lewat pemilih akun aplikasi
  if(app)b+='<button type="button" class="hsee" data-happ="masuk"><span class="gi">'+J.grid+'</span><span class="bd"><b>Akun lain</b><small>Pilih akun UNPRI lain, mis. Pusat Karir untuk CEDC</small></span><span class="hrel">Ganti akun</span></button>';
  else if(live&&!opts.includes("ANALIS")&&!(opts.length>2))b+='<a class="hsee" href="https://accounts.google.com/AccountChooser?continue='+encodeURIComponent(HP_PORTAL)+'" target="_blank" rel="noopener" data-hganti><span class="gi">'+J.grid+'</span><span class="bd"><b>CEDC</b><small>Semua unit · akun Pusat Karir</small></span><span class="hrel">Login ulang</span></a>';
  b+='</div><div class="hsep"></div>';
  if(live)b+='<a class="hmen" href="https://myaccount.google.com/" target="_blank" rel="noopener">'+J.gear+'Kelola akun Google</a>'+(app?'<button type="button" class="hmen" data-happ="keluar">'+J.out+'Keluar</button>':'<a class="hmen" href="'+HP_KELUAR+'" target="_blank" rel="noopener" data-hganti>'+J.out+'Keluar</a>');
  return b;
}
function hpAkun(){
  let b=akunInti(true);
  b+='<div class="hsep"></div><div class="hhelp"><p><b>Hari ini</b> berisi agenda semua unit hari ini dan besok. Geser kegiatan unit Anda ke kanan, atau ketuk lingkarannya, untuk melapor hasilnya.</p><p><b>Agenda</b> menampilkan kalender bersama. Ketuk jam kosong untuk membuat kegiatan di jam itu.</p><p><b>Laporan</b>: satu laporan per program per bulan, paling lambat tanggal 5 bulan berikutnya. Dot menunjukkan capaian: hijau 100% ke atas, kuning 60 sampai 99%, merah di bawah 60%, cincin abu belum diisi.</p></div>';
  b+='<p class="hhint">'+esc(live?"Data tersimpan di Google Sheets CEDC. Agenda terbit masuk Master Agenda CEDC UNPRI.":"Mode lokal: data contoh tersimpan di browser ini.")+'</p>';
  return {body:b,foot:""};
}
function hpCari(top){
  const q=fold((top.q||"").trim());
  let b='<div class="hfh"><button type="button" class="hib" data-hclose aria-label="Kembali">'+J.back+'</button><input id="hpQ" class="hq" type="search" value="'+esc(top.q||"")+'" placeholder="Cari kegiatan atau program" aria-label="Cari kegiatan atau program" autocomplete="off"></div><div id="hpQres">'+hpCariHasil(q)+'</div>';
  return {body:b,foot:"",after:()=>{const i=$("#hpQ");if(i&&document.activeElement!==i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}}};
}
function hpCariHasil(q){
  if(q.length<2)return '<p class="hhint">Ketik paling sedikit 2 huruf: judul kegiatan, lokasi, unit, atau nama program.</p>';
  const acts=findActs(q),ps=findProgs(q);
  if(!acts.length&&!ps.length)return '<p class="hhint">Tidak ada kegiatan atau program yang cocok.</p>'+(hpTanyaAda()?'<button type="button" class="hchip" data-hact="tanya-cari" data-q="'+esc(hpTop()?.q||q)+'">'+J.tanya+'Tanyakan ke Tanya CEDC</button>':'');
  return (acts.length?hpSec("Kegiatan",acts.length)+acts.map(a=>'<button type="button" class="hpr" data-hopen-a="'+esc(a.id)+'">'+hpDot(cv(a.unit))+'<span class="bd"><b>'+mark(a.title,q)+'</b><small>'+esc(fShort(a.day)+", "+hm(a.start)+" · "+a.unit)+(a.location?" · "+mark(a.location,q):"")+(a.kind==="draft"?" · draf":"")+'</small></span></button>').join(""):"")+
    (ps.length?hpSec("Program",ps.length)+ps.map(p=>'<button type="button" class="hpr" data-hprog="'+esc(p.id)+'" data-hmo="'+today().slice(0,7)+'"><span class="ic">'+J.doc+'</span><span class="bd"><b>'+mark(p.name,q)+'</b><small>'+esc(p.unit)+' · laporan bulanan</small></span></button>').join(""):"");
}

// ===== hp/09_aksi.js
// Versi HP: penangan ketuk, ketik, dan geser. Semua aksi data memakai fungsi web yang sama
// (persist, classify, dismiss, saveReport, m.*) sehingga server dan aturan tidak berubah. (c) CEDC UNPRI.
let hpNoClick=0,hpQT=0;
async function hpBtnBusy(btn,label,fn,opts){
  if(!btn)return await fn();
  if(btn.dataset?.busy==="1"){
    if(opts?.allowNested)return await fn();
    return;
  }
  const prevHtml=btn.innerHTML,prevDisabled=btn.disabled,prevBusy=btn.getAttribute("aria-busy");
  btn.disabled=true;
  btn.dataset.busy="1";
  btn.classList.add("is-busy");
  btn.setAttribute("aria-busy","true");
  btn.innerHTML='<span class="hp-spin" aria-hidden="true"></span>'+(label?'<span>'+esc(label)+'</span>':prevHtml);
  try{
    return await fn();
  }finally{
    if(btn.isConnected){
      btn.classList.remove("is-busy");
      delete btn.dataset.busy;
      if(prevBusy===null)btn.removeAttribute("aria-busy");else btn.setAttribute("aria-busy",prevBusy);
      btn.innerHTML=prevHtml;
      btn.disabled=prevDisabled;
    }
  }
}
function hpUnitFilter(u){
  if(u==="*")off.clear();
  else if(!off.size){off=new Set(UNITS.filter(x=>x!==u));}
  else{off.has(u)?off.delete(u):off.add(u);if(off.size>=UNITS.length)off.clear();}
  ls.set(FKEY,[...off]);hpRender();
}
async function hpAct(x,t,top){
  const id=top?.id,a=id?act(id):null;
  const f={
    cari:()=>hpOpen("cari",{q:""}),akun:()=>hpOpen("akun"),
    tanya:()=>hpOpen("tanya"),"ai-suara":()=>typeof hpAmbientSuaraMulai==="function"?hpAmbientSuaraMulai():hpOpen("tanya"),"tanya-reset":()=>{if(typeof sua!=="undefined"&&sua)hpSuaraStop("");tny.m=[];if(typeof tnyPraBatal==="function")tnyPraBatal();hpTanyaGambar();},"tanya-contoh":()=>hpTanyaKirim(t.dataset.q),suara:()=>hpSuaraMulai(),"suara-stop":()=>hpSuaraStop("",true),"tanya-draf":()=>{const x=tny.m[+t.dataset.i];if(!x)return;if(sua){sua.draf=null;hpSuaraStop("");}tnyBukaDraf(x.j,x.d);},"tanya-cari":()=>{hpOpen("tanya");hpTanyaKirim(t.dataset.q);},
    export:()=>exportBI(),
    scan:async()=>hpBtnBusy(t,"Memeriksa...",async()=>{const r=await CEDCPilot.bridge(google,"portalImporSekarang");snack(r.message);if(r.baru)await loadRecords();}),
    pilih:()=>{hpBuatSync($("#hpForm"));hpOpen("pilih");},
    "pilih-ok":()=>{hdraft.program=top.sel;hdraft.lapor=true;hpBack(1);},
    "pilih-nanti":()=>{hdraft.program="";hdraft.lapor=true;hpBack(1);},
    "program-baru":()=>hpProgramStart(top?.o==="pilih"?"buat":"laporan"),
    "program-dari":()=>hpProgramStart("detail",id),
    "program-ubah":()=>hpProgramEdit(t.dataset.id||id),
    "pustaka-kelola":()=>{if(isAdmin())hpOpen("pustaka",{tab:"usulan"});},
    "ekspor-buka":()=>hpOpen("ekspor",{m:hs.m,eksporUnit:HP_EKSPOR_UNITS.includes(unit)?unit:"CARU",eksporBusy:"",eksporResult:null,ringkasanEksekutif:"",ringkasanBusy:false,ringkasanStatus:"",ringkasanCadangan:false,ringkasanCatatan:"",ringkasanErr:"",ringkasanKey:(HP_EKSPOR_UNITS.includes(unit)?unit:"CARU")+"|"+hs.m}),
    "ekspor-ai-ringkas":()=>hpBtnBusy(t,"Menyusun ringkasan...",()=>hpEksporRingkasAi(top)),
    "ekspor-pdf":()=>hpBtnBusy(t,"Menyiapkan PDF...",()=>hpEksporJalankan(top,"pdf")),
    "ekspor-xlsx":()=>hpBtnBusy(t,"Menyiapkan Excel...",()=>hpEksporJalankan(top,"xlsx")),
    "pakai-contoh":()=>{hpProgSync($("#hpProg"));const s=m.suggestions(unit,pdraft.name||pdraft.hint);if(s&&!pdraft.inds.length){pdraft.inds=s.defs.map(([n,me,mt])=>{const std=hpSatMatch(me);return {name:n,measure:me,method:mt,definition:"",customSatuan:!!(me&&!std),lastStd:std||""};});pdraft.open=-1;hpOverlay();}},
    "ind-tambah":()=>{hpProgSync($("#hpProg"));pdraft.inds.push({name:"",measure:"",method:"MANUAL",definition:"",customSatuan:false,lastStd:""});pdraft.open=pdraft.inds.length-1;hpOverlay();$('.hied [data-hf="name"]')?.focus();},
    "d-agenda":()=>hpBtnBusy(t,"Menyimpan...",()=>classify(id,"agenda")),
    "d-link":()=>hpBtnBusy(t,"Menghubungkan...",()=>classify(id,"report",top.sel)),
    "d-report":()=>hpBtnBusy(t,"Menyimpan...",()=>classify(id,"report","")),
    "d-abaikan":()=>hpBtnBusy(t,"Mengabaikan...",async()=>{await dismiss(id);hpBack(1);}),
    "d-ubah":()=>{if(!related(a)||a.status!=="scheduled")return;tnyPindahUnit(a.unit);hpBukaUbah(a);},
    "d-batal":()=>{top.cancel=true;hpOverlay();},
    "d-batal-tidak":()=>{top.cancel=false;hpOverlay();},
    "d-batal-ya":()=>hpBtnBusy(t,"Membatalkan...",async()=>{if(!related(a))return;const before=a.status;a.status="cancelled";try{await persist("activity",a);}catch(err){a.status=before;throw err;}top.cancel=false;save();hpRender();snack("Kegiatan dibatalkan.");tnyCatatKegiatan(a,"dibatalkan");})
  }[x];
  if(f)await f();
}
async function hpSubmit(k,t,top){
  if(k==="buat"){hpBuatSync($("#hpForm"));await hpBtnBusy(t,hdraft.editId?"Menyimpan perubahan...":hdraft.guests?.length?"Menerbitkan & mengundang...":"Menerbitkan...",()=>hpPublish());}
  else if(k==="laporan")await hpSaveReport($("#hpRep"),t);
  else if(k==="program")await hpBtnBusy(t,pdraft?.editId?"Menyimpan perubahan...":"Menyimpan program...",()=>hpSaveProgram(top));
  else if(k==="lapor")await hpBtnBusy(t,"Menyimpan hasil...",()=>hpSaveLapor($("#hpLap")));
}
function hpLaporSync(top){
  const f=$("#hpLap");if(!f||!top)return;const d=new FormData(f);
  top.status=d.get("status")||top.status;
  top.actual=d.get("actual")||top.actual;
  top.vals={};$$('.stp input:not([data-hex-input])',f).forEach(i=>{top.vals[i.name]=i.value;});
  const kEl=$('textarea[name="kendala"]',f),tlEl=$('textarea[name="tindakLanjut"]',f);
  if(kEl)top.kendala=kEl.value;
  if(tlEl)top.tindakLanjut=tlEl.value;
  const tog=$('[data-hekst-tog]',f);
  if(tog)top.adaEksternal=!!tog.checked;
  if(Array.isArray(top.peserta)){
    $$('[data-hpes-f][data-hpes-idx]',f).forEach(el=>{
      const idx=+el.dataset.hpesIdx,fld=el.dataset.hpesF;
      if(top.peserta[idx]&&fld)top.peserta[idx][fld]=el.value;
    });
  }
  const tmp=$('[data-htempel-teks]',f);
  if(tmp)top.tempelTeks=tmp.value;
  if(!top.extras||typeof top.extras!=="object")top.extras={};
  $$('[data-hex-input]',f).forEach(el=>{top.extras[el.dataset.hexInput]=el.value;});
  const sx=$('[data-hex-search]',f);if(sx)top.extraSearch=sx.value;
  const ub=$('[data-husulan-box]',f);
  if(ub){
    const u=top.usulanDraft||(top.usulanDraft={label:"",field_type:"number",unit_or_options:"",reason:"",is_private:false});
    const ul=$('[data-husulan-label]',ub),ut=$('[data-husulan-type]',ub),uu=$('[data-husulan-unit]',ub),ur=$('[data-husulan-reason]',ub),up=$('[data-husulan-priv]',ub);
    if(ul)u.label=ul.value;if(ut)u.field_type=ut.value;if(uu)u.unit_or_options=uu.value;if(ur)u.reason=ur.value;if(up)u.is_private=!!up.checked;
  }
  if(typeof hpDrafLaporJadwal==="function")hpDrafLaporJadwal(top);
}
function hpPick(t,d,top){
  if(d.hguest!==undefined){hpBuatSync($("#hpForm"));const g=hdraft.guests,t=tamuDari(unit);hdraft.guests=d.hguest==="*"?(t.every(u=>g.includes(u))?[]:t):g.includes(d.hguest)?g.filter(x=>x!==d.hguest):[...g,d.hguest];hpOverlay();return true;}
  if(d.hlaporseg!==undefined){hpBuatSync($("#hpForm"));hdraft.lapor=d.hlaporseg==="1";if(hdraft.lapor&&!hdraft.program)hdraft.program=HPL.mirip(hdraft.title,programs())?.id||"";hpOverlay();return true;}
  if(d.hpick!==undefined){top.sel=d.hpick;hpOverlay();return true;}
  if(d.hseg!==undefined){top.seg=d.hseg;hpOverlay();return true;}
  if(d.hsel!==undefined){top.sel=d.hsel;hpOverlay();return true;}
  if(d.hjenis!==undefined){hpProgSync($("#hpProg"));pdraft.activityType=d.hjenis;hpOverlay();return true;}
  if(d.hsatLain!==undefined){hpProgSync($("#hpProg"));const idx=+t.closest(".hied").dataset.hidx,x=pdraft.inds[idx];if(x){const cur=hpSatIsCustom(x);if(cur){x.customSatuan=false;x.measure=x.lastStd||"";}else{const std=hpSatMatch(x.measure);if(std)x.lastStd=std;x.customSatuan=true;x.measure=std?"":x.measure;}hpOverlay();if(x.customSatuan)$('.hied[data-hidx="'+idx+'"] [data-hf="measure"]')?.focus();}return true;}
  if(d.hmethod!==undefined){hpProgSync($("#hpProg"));pdraft.inds[+t.closest(".hied").dataset.hidx].method=d.hmethod;hpOverlay();return true;}
  if(d.hindopen!==undefined){hpProgSync($("#hpProg"));pdraft.open=+d.hindopen;hpOverlay();return true;}
  if(d.hindrm!==undefined){hpProgSync($("#hpProg"));pdraft.inds.splice(+d.hindrm,1);pdraft.open=-1;hpOverlay();return true;}
  if(d.hstat!==undefined){hpLaporSync(top);top.status=d.hstat;hpOverlay();return true;}
  if(d.hfak!==undefined){hpLaporSync(top);if(!Array.isArray(top.fakultas))top.fakultas=[];const k=d.hfak;top.fakultas=top.fakultas.includes(k)?top.fakultas.filter(x=>x!==k):[...top.fakultas,k];hpOverlay();return true;}
  if(d.hpesAdd!==undefined){hpLaporSync(top);if(!Array.isArray(top.peserta))top.peserta=[];top.peserta.push({id:"",nama:"",instansi:"",jabatan:""});hpOverlay();$('[data-hpes-f="nama"][data-hpes-idx="'+(top.peserta.length-1)+'"]')?.focus();return true;}
  if(d.hpesRm!==undefined){hpLaporSync(top);const idx=+d.hpesRm;if(Array.isArray(top.peserta))top.peserta.splice(idx,1);hpOverlay();return true;}
  if(d.hpesTempel!==undefined){hpLaporSync(top);top.tempelOpen=true;hpOverlay();$('[data-htempel-teks]')?.focus();return true;}
  if(d.hpesTutup!==undefined){hpLaporSync(top);top.tempelOpen=false;hpOverlay();return true;}
  if(d.hstep!==undefined){const i=$("input",t.closest(".stp"));i.value=HPL.step(i.value,+d.hstep);hpLaporSync(top);const s=$("small",t.closest(".hnum"));if(s)s.textContent=s.textContent.replace(/ · belum diketahui$/,"")+(i.value===""?" · belum diketahui":"");return true;}
  if(d.hpinned!==undefined){if(!isAdmin())return true;hpProgSync($("#hpProg"));if(!Array.isArray(pdraft.pinnedFields))pdraft.pinnedFields=[];const fid=d.hpinned;pdraft.pinnedFields=pdraft.pinnedFields.includes(fid)?pdraft.pinnedFields.filter(x=>x!==fid):[...pdraft.pinnedFields,fid];hpOverlay();return true;}
  if(d.hexPickOpen!==undefined){hpLaporSync(top);top.extraOpen=!top.extraOpen;if(!top.extraOpen)top.usulanOpen=false;hpOverlay();if(top.extraOpen)$('[data-hex-search]')?.focus();return true;}
  if(d.hexAdd!==undefined){hpLaporSync(top);const fid=d.hexAdd;if(!Array.isArray(top.extraOrder))top.extraOrder=[];if(!top.extraOrder.includes(fid))top.extraOrder.push(fid);if(!top.extras||typeof top.extras!=="object")top.extras={};if(top.extras[fid]===undefined)top.extras[fid]="";top.extraOpen=false;top.usulanOpen=false;top.extraSearch="";hpOverlay();$('[data-hex-input="'+CSS.escape(fid)+'"]')?.focus();return true;}
  if(d.hexRm!==undefined){hpLaporSync(top);const fid=d.hexRm;if(Array.isArray(top.extraOrder))top.extraOrder=top.extraOrder.filter(x=>x!==fid);if(top.extras&&typeof top.extras==="object")delete top.extras[fid];hpOverlay();return true;}
  if(d.hexOpt!==undefined){hpLaporSync(top);const fid=d.hexOpt,val=d.hexVal??"";if(!top.extras||typeof top.extras!=="object")top.extras={};const def=pustakaById(fid),CP=globalThis.CEDC_PUSTAKA;top.extras[fid]=CP?.toggleNilaiSelect?CP.toggleNilaiSelect(top.extras[fid],val,def):(String(top.extras[fid]??"")===val?"":val);hpOverlay();return true;}
  if(d.hexUsulanOpen!==undefined){hpLaporSync(top);top.usulanOpen=true;top.usulanMsg="";hpOverlay();$('[data-husulan-label]')?.focus();return true;}
  if(d.hexUsulanClose!==undefined){hpLaporSync(top);top.usulanOpen=false;hpOverlay();return true;}
  if(d.hpustTab!==undefined){hpPustakaSync(top);top.tab=d.hpustTab;hpOverlay();return true;}
  if(d.hpustAddOpen!==undefined){hpPustakaSync(top);top.addOpen=!top.addOpen;hpOverlay();if(top.addOpen)$('[data-hpust-new-label]')?.focus();return true;}
  if(d.husulanEditJenis!==undefined){hpPustakaSync(top);const ed=top.editUsulan?.[d.pid],k=d.husulanEditJenis;if(ed){const arr=Array.isArray(ed.activity_types)?ed.activity_types:[];ed.activity_types=arr.includes(k)?arr.filter(x=>x!==k):[...arr,k];hpOverlay();}return true;}
  if(d.hpustNewJenis!==undefined){hpPustakaSync(top);const ad=top.addDraft||(top.addDraft={label:"",field_type:"number",unit_or_options:"",activity_types:[],is_private:false}),k=d.hpustNewJenis;const arr=Array.isArray(ad.activity_types)?ad.activity_types:[];ad.activity_types=arr.includes(k)?arr.filter(x=>x!==k):[...arr,k];hpOverlay();return true;}
  if(d.hunitsel!==undefined){unitSel.value=d.hunitsel;unit=d.hunitsel;active="";hdraft={};hpBack(1);return true;}
  return false;
}
async function hpClick(t,e){
  const d=t.dataset,top=hpTop();hpNest=!!t.closest("#hpSheet,#hpFull");
  if(t.id==="hpFab"||t.id==="hpNew"){hpNewDraft();hpOpen("buat");return;}
  if(d.hclose!==undefined){if(hs.s==="tindakan"&&hs.st.length===1)hpTindOff=true;hpBack(1);return;}
  if(d.hgo){const p={s:d.hgo};if(d.hv)p.v=d.hv;if(d.hgo==="agenda"&&d.hv)p.d=today();if(d.hd){p.d=d.hd;p.v="hari";}if(d.hm)p.m=d.hm;hpGo(p);hpMain.scrollTop=0;return;}
  if(d.hopenA){hpOpen("detail",{id:d.hopenA});return;}
  if(d.hlapor){
    if(top?.o==="detail"&&hs.st.length>=2&&hs.st[hs.st.length-2]?.o==="lengkapi"){
      hs={...hs,st:[...hs.st.slice(0,-1),{o:"lapor",id:d.hlapor}]};
      hpReplace();hpRender();return;
    }
    hpOpen("lapor",{id:d.hlapor});return;
  }
  if(d.hprog){hpOpen("lengkapi",{id:d.hprog,m:d.hmo||hs.m});return;}
  if(d.hday){hs={...hs,d:d.hday,v:hs.v==="bulan"?"hari":hs.v};hpReplace();hpLastS="";hpRender();return;}
  if(d.hdayV){hs={...hs,d:d.hdayV,v:"hari"};hpPush();hpLastS="";hpRender();return;}
  if(d.hmp!==undefined){hpMP=hpMP?0:+hs.d.slice(0,4);hpRender();return;}
  if(d.hmpy){hpMP+= +d.hmpy;hpRender();return;}
  if(d.hmpm){hpMonthGo(d.hmpm);return;}
  if(d.hview){hpMP=0;hs={...hs,v:d.hview};ls.set(hpVK(),hs.v);hpReplace();hpLastS="";hpRender();return;}
  if(d.hunit){hpUnitFilter(d.hunit);return;}
  if(d.hunitx){hpUnitToggle(d.hunitx);return;}
  if(d.hmini){hs={...hs,d:addMonth(hs.d.slice(0,7),+d.hmini)+"-01"};hpReplace();hpLastS="";hpRender();return;}
  if(d.hshift){hpShift(+d.hshift,hs.v==="bulan"?30:hs.v==="hari"?1:7);return;}
  if(d.hmonth){hs={...hs,m:d.hmonth};hpReplace();hpRender();return;}
  if(d.hslot&&owned()){const y=e.clientY-t.getBoundingClientRect().top,mn=hpH0*60+Math.floor(y/HPX*2)*30;hpNewDraft({day:d.hslot,start:tstr(Math.max(0,Math.min(mn,23*60)))});hpOpen("buat");return;}
  if(hpPick(t,d,top))return;
  if(d.haud){await hpBtnBusy(t,"Mencatat...",async()=>{await classify(top.id,"report",d.haud,toAgenda());hpBack(1);});return;}
  if(d.hmeet){await hpBtnBusy(t,d.hmeet==="retry"?"Menyiapkan Meet...":"Menerbitkan...",async()=>{const a=m.finishMeet(unit,act(top.id),d.hmeet);await persist("activity",a);save();hpRender();if(d.hmeet==="retry")finishLater(a);});return;}
  if(d.hpesMasuk!==undefined){await hpBtnBusy(t,"Merapikan daftar...",()=>hpPesertaTempelMasuk(top));return;}
  if(d.hexUsulanSend!==undefined){await hpBtnBusy(t,"Mengirim usulan...",()=>hpUsulanKirim(top));return;}
  if(d.husulanApprove!==undefined||d.husulanReject!==undefined){const ok=d.husulanApprove!==undefined;await hpBtnBusy(t,ok?"Menyetujui...":"Menolak...",()=>hpTinjauUsulan(top,ok?d.husulanApprove:d.husulanReject,ok?"approved":"rejected"));return;}
    if(d.hpustNewSave!==undefined){await hpBtnBusy(t,"Menyimpan...",()=>hpPustakaTambah(top));return;}
    if(d.hpustToggle!==undefined){await hpBtnBusy(t,"Memperbarui...",()=>hpPustakaToggle(d.hpustToggle));return;}
    if(d.hbuktiPick){const card=t.closest("[data-hbukti-card]"),inp=card&&$('input[type="file"][data-hbukti-file="'+CSS.escape(d.hbuktiPick)+'"]',card);if(inp){inp.value="";inp.click();}return;}
    if(d.hbuktiRm){await hpBtnBusy(t,"Menghapus...",()=>hpHapusBukti(t,d.hbuktiRm,top));return;}
    if(d.hdrafBuang!==undefined){if(typeof hpDrafBuangKlik==="function")hpDrafBuangKlik(t,top);return;}
    if(d.hsubmit||d.hact){if((d.hsubmit||d.hact==="d-batal-ya")&&typeof tnyTahanKirim!=="undefined"&&Date.now()<tnyTahanKirim)return;if(d.hsubmit)await hpSubmit(d.hsubmit,t,top);else await hpAct(d.hact,t,top);}
  }
function hpUnduhBase64(fileName,mimeType,base64){
  const b64=String(base64||"").replace(/\s+/g,"");
  const bin=atob(b64);
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const blob=new Blob([bytes],{type:mimeType||"application/octet-stream"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url;
  a.download=String(fileName||"laporan-cedc");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function hpEksporRingkasAi(top){
  if(!top||top.ringkasanBusy||top.eksporBusy)return;
  const mo=top.m||hs.m,multi=hpEksporMulti();
  const defUnit=HP_EKSPOR_UNITS.includes(unit)?unit:"CARU";
  const sel=multi?(top.eksporUnit||defUnit):defUnit;
  if(sel==="ALL"){
    top.ringkasanErr="Pilih satu unit terlebih dahulu untuk membuat ringkasan eksekutif PDF.";
    hpOverlay();return;
  }
  const reqKey=sel+"|"+mo;
  top.ringkasanKey=reqKey;
  top.ringkasanBusy=true;
  top.ringkasanErr="";
  top.ringkasanCatatan="";
  hpOverlay();
  try{
    let r=null;
    if(live){
      r=await CEDCPilot.bridge(google,"ringkasEksporAi",{unit:sel,month:mo});
    }else{
      const CE=globalThis.CEDC_EKSPOR,CB=globalThis.CEDC_BOT;
      const data=CE?.susunDataEkspor?CE.susunDataEkspor(db,{unit:sel,month:mo}):null;
      if(CB?.ringkasEksporCadangan&&data){
        r={ringkasan:CB.ringkasEksporCadangan(data),cadangan:true,catatan:"Mode demo lokal: menggunakan ringkasan otomatis."};
      }else{
        const ps=Array.isArray(data?.programs)?data.programs:(db.programs||[]).filter(p=>p.unit===sel&&p.status!=="archived");
        const acts=Array.isArray(data?.activities)?data.activities:(db.activities||[]).filter(a=>a.unit===sel&&a.published&&a.status!=="cancelled"&&((a.day||"").slice(0,7)===mo||(a.actual||"").slice(0,7)===mo));
        const doneCount=acts.filter(a=>a.status==="done").length;
        const st=data?.stats||{};
        const jProg=st.programs!==undefined?st.programs:ps.length;
        const jKeg=st.activities!==undefined?st.activities:acts.length;
        const jInd=st.indicators!==undefined?st.indicators:ps.reduce((s,p)=>s+((p.indicators||[]).length),0);
        r={
          ringkasan:"Pada periode "+fMonth(mo)+", unit "+sel+" mencatat "+jProg+" program dengan "+jInd+" indikator yang dipantau. Sebanyak "+jKeg+" kegiatan tercatat pada periode ini" +(st.activities===undefined?" ("+doneCount+" terlaksana)":"")+". Ringkasan ini disusun otomatis dari data agregat portal; silakan sunting seperlunya sebelum mengunduh PDF.",
          cadangan:true,
          catatan:"Mode demo lokal: menggunakan ringkasan otomatis dari data agregat."
        };
      }
    }
    const nowUnit=multi?(top.eksporUnit||defUnit):defUnit;
    if(nowUnit+"|"+(top.m||hs.m)!==reqKey)return;
    const clean=String(r?.ringkasan||"").replace(/[\u2013\u2014]/g,"-").trim().slice(0,1200);
    if(!clean)throw new Error("Ringkasan belum berhasil disusun.");
    top.ringkasanEksekutif=clean;
    top.ringkasanCadangan=!!r?.cadangan;
    top.ringkasanStatus=r?.cadangan?"Otomatis (cadangan)":("Draf dari AI"+(r?.model?" ("+String(r.model).replace(/[\u2013\u2014]/g,"-")+")":""));
    top.ringkasanCatatan=String(r?.catatan||"").replace(/[\u2013\u2014]/g,"-").trim();
    snack(r?.cadangan?"Ringkasan otomatis siap disunting.":"Draf ringkasan AI siap disunting.");
  }catch(err){
    const nowUnit=multi?(top.eksporUnit||defUnit):defUnit;
    if(nowUnit+"|"+(top.m||hs.m)!==reqKey)return;
    top.ringkasanErr=String(err?.message||err||"Gagal menyusun ringkasan.").replace(/[\u2013\u2014]/g,"-").slice(0,220);
  }finally{
    const nowUnit=multi?(top.eksporUnit||defUnit):defUnit;
    if(nowUnit+"|"+(top.m||hs.m)===reqKey)top.ringkasanBusy=false;
    hpOverlay();
  }
}
async function hpEksporJalankan(top,format){
  if(!top||top.eksporBusy)return;
  const mo=top.m||hs.m,multi=hpEksporMulti();
  const defUnit=HP_EKSPOR_UNITS.includes(unit)?unit:"CARU";
  const sel=multi?(top.eksporUnit||defUnit):defUnit;
  if(format==="pdf"&&sel==="ALL")throw new Error("Pilih satu unit untuk mengunduh PDF laporan bulanan.");
  const ringkasan=format==="pdf"?String(top.ringkasanEksekutif||"").replace(/[\u2013\u2014]/g,"-").trim().slice(0,1200):"";
  top.eksporBusy=format;top.eksporResult=null;hpOverlay();
  try{
    let res;
    if(live){
      const payload={format,unit:sel,month:mo};
      if(format==="pdf"&&ringkasan)payload.ringkasanEksekutif=ringkasan;
      res=await CEDCPilot.bridge(google,"eksporLaporan",payload);
    }else{
      const CE=globalThis.CEDC_EKSPOR;
      if(!CE?.susunDataEkspor)throw new Error("Modul ekspor belum tersedia di mode lokal. Buka aplikasi online untuk mengunduh laporan.");
      const opts=format==="pdf"&&ringkasan?{unit:sel,month:mo,ringkasanEksekutif:ringkasan}:{unit:sel,month:mo};
      const data=CE.susunDataEkspor(db,opts);
      if(format==="xlsx"){
        if(!CE.buatXlsxBase64)throw new Error("Modul ekspor Excel belum tersedia di mode lokal.");
        const out=CE.buatXlsxBase64(data);
        res={
          fileName:(typeof out==="object"&&out?.fileName)||data?.fileName||("Rekap_CEDC_"+sel+"_"+mo+".xlsx"),
          mimeType:(typeof out==="object"&&out?.mimeType)||"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          base64:typeof out==="string"?out:(out?.base64||""),
          driveUrl:"",
          stats:(typeof out==="object"&&out?.stats)||data?.stats||null
        };
      }else{
        if(!CE.buatHtmlPdf)throw new Error("Modul ekspor PDF belum tersedia di mode lokal.");
        const out=CE.buatHtmlPdf(data);
        const html=typeof out==="string"?out:(out?.html||"");
        const bytes=new TextEncoder().encode(html);
        let bin="";for(let i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
        res={
          fileName:(typeof out==="object"&&out?.fileName)||("Laporan_"+sel+"_"+mo+".html"),
          mimeType:"text/html;charset=utf-8",
          base64:btoa(bin),
          driveUrl:"",
          stats:(typeof out==="object"&&out?.stats)||data?.stats||null
        };
      }
    }
    if(!res||!res.base64)throw new Error("Berkas laporan belum berhasil disiapkan oleh server.");
    hpUnduhBase64(res.fileName,res.mimeType,res.base64);
    top.eksporResult={
      format,
      unit:sel,
      month:mo,
      fileName:String(res.fileName||""),
      mimeType:String(res.mimeType||""),
      driveUrl:hpSafeDriveUrl(res.driveUrl),
      stats:res.stats||null
    };
    snack("Laporan berhasil diunduh.");
  }finally{
    top.eksporBusy="";hpOverlay();
  }
}
function hpBuktiBusy(card,busy,msg="",sub="",pct=null){
  if(!card||!card.isConnected)return;
  const on=!!busy;
  card.classList.toggle("is-busy",on);
  $$("[data-hbukti-pick],[data-hbukti-rm]",card).forEach(b=>{b.disabled=on;});
  const st=$("[data-hbukti-busy]",card);
  if(st){
    st.hidden=!on;
    const tx=$("[data-hbukti-busy-tx]",st);
    if(tx)tx.textContent=msg||"";
    else st.textContent=msg||"";
    const subEl=$("[data-hbukti-busy-sub]",st);
    if(subEl){subEl.textContent=sub||"";subEl.hidden=!sub;}
    const bar=$(".hp-bukti-bar",st);
    const barFill=$("[data-hbukti-busy-bar]",st);
    const pctEl=$("[data-hbukti-busy-pct]",st);
    if(typeof pct==="number"&&Number.isFinite(pct)){
      const clamped=Math.max(0,Math.min(100,pct));
      if(bar)bar.classList.add("det");
      if(barFill)barFill.style.width=clamped+"%";
      if(pctEl){pctEl.textContent=Math.round(clamped)+"%";pctEl.hidden=false;}
    }else{
      if(bar)bar.classList.remove("det");
      if(barFill)barFill.style.width="";
      if(pctEl){pctEl.textContent="";pctEl.hidden=true;}
    }
  }
}
async function hpUnggahBuktiInput(input,top){
  const allFiles=Array.from(input.files||[]);
  if(!allFiles.length)return;
  const MAX_FILES=20;
  const files=allFiles.slice(0,MAX_FILES);
  const skippedCount=Math.max(0,allFiles.length-MAX_FILES);
  const card=input.closest("[data-hbukti-card]");
  const actId=card?.dataset.hbuktiAct||top?.id;
  const a=act(actId);
  if(!a||!related(a))throw new Error("Hanya PIC unit pemilik yang dapat mengunggah bukti.");
  const pickedCat=String(input.dataset.hbuktiFile||"").trim();
  const p=prg(a.program),KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const rawActType=(p&&(p.activityType||(KJ?.dariKatalog?KJ.dariKatalog(p.id):"")))||"";
  const existingActive=(Array.isArray(a.bukti)?a.bukti:[]).filter(x=>x&&x.status!=="deleted");
  const assignedList=existingActive.map(x=>({category:x.category||x.kategori||""}));
  const jobs=files.map((file,idx)=>{
    let cat=pickedCat;
    if(cat==="campuran"||!["foto","notulen","dokumen"].includes(cat)){
      cat=typeof hpTentukanKategoriBerkas==="function"
        ?hpTentukanKategoriBerkas(file,rawActType,assignedList)
        :(/^image\/(jpeg|png|webp)$/i.test(file.type||"")||/\.(jpe?g|png|webp)$/i.test(file.name||"")?"foto":"dokumen");
      assignedList.push({category:cat});
    }
    return {file,category:cat,idx};
  });
  const totalFiles=jobs.length;
  const isSingle=totalFiles===1;
  const singleIsImg=isSingle&&(/^image\/(jpeg|png|webp)$/i.test(jobs[0].file.type||"")||/\.(jpe?g|png|webp)$/i.test(jobs[0].file.name||""));
  const fmtNames=arr=>{
    const names=arr.map(x=>String(x?.fileName||x?.file?.name||"berkas"));
    return names.slice(0,2).join(", ")+(names.length>2?" + "+(names.length-2)+" lainnya":"");
  };
  const initMsg=isSingle
    ?(jobs[0].category==="foto"?"Mengompres foto...":singleIsImg?"Mengompres gambar...":"Menyiapkan berkas...")
    :("Menyiapkan "+totalFiles+" berkas...");
  hpBuktiBusy(card,true,initMsg,fmtNames(jobs),5);
  try{
    if(top&&$("#hpLap"))hpLaporSync(top);
    const prepResults=new Array(totalFiles);
    let nextIdx=0,donePrep=0;
    const runPrepWorker=async()=>{
      while(nextIdx<totalFiles){
        const i=nextIdx++,job=jobs[i];
        try{
          const payload=await hpBacaBerkas(job.file,job.category);
          prepResults[i]={status:"fulfilled",value:payload,job};
        }catch(err){
          prepResults[i]={status:"rejected",reason:err,job};
        }finally{
          donePrep++;
          const prepPct=5+(donePrep/totalFiles)*10;
          const subPrep=totalFiles>1?("Siap "+donePrep+" dari "+totalFiles+" berkas"):String(job.file.name||"");
          hpBuktiBusy(card,true,initMsg,subPrep,prepPct);
        }
      }
    };
    const workers=[];
    for(let w=0;w<Math.min(3,totalFiles);w++)workers.push(runPrepWorker());
    await Promise.allSettled(workers);

    const valid=[],failed=[];
    const cleanErr=err=>String(err?.message||err||"Gagal diproses.").replace(/[\u2013\u2014]/g,"-");
    prepResults.forEach(r=>{
      if(!r)return;
      if(r.status==="fulfilled"&&r.value)valid.push(r.value);
      else failed.push({fileName:String(r?.job?.file?.name||"berkas"),error:cleanErr(r?.reason)});
    });
    if(!valid.length){
      throw new Error(failed.length===1?failed[0].error:(failed.length+" berkas tidak valid: "+failed[0].fileName+" ("+failed[0].error+")"));
    }

    const MAX_CHUNK_ITEMS=8,MAX_CHUNK_CHARS=7000000;
    const chunks=[];
    let curChunk=[],curChars=0;
    for(const item of valid){
      const len=String(item.dataBase64||"").length+String(item.thumbData||"").length;
      if(curChunk.length>0&&(curChunk.length>=MAX_CHUNK_ITEMS||curChars+len>MAX_CHUNK_CHARS)){
        chunks.push(curChunk);curChunk=[];curChars=0;
      }
      curChunk.push(item);curChars+=len;
    }
    if(curChunk.length)chunks.push(curChunk);

    const applyServerRes=res=>{
      if(res?.activity&&res.activity.id){
        const idx=db.activities.findIndex(x=>x.id===res.activity.id);
        if(idx>=0)Object.assign(db.activities[idx],res.activity);else db.activities.push(res.activity);
      }else{
        if(res?.bukti){
          a.bukti=Array.isArray(a.bukti)?[...a.bukti,res.bukti]:[res.bukti];
        }
        if(Array.isArray(res?.berhasil)&&res.berhasil.length){
          const unwrapped=res.berhasil.map(x=>x&&x.bukti?x.bukti:x).filter(Boolean);
          a.bukti=Array.isArray(a.bukti)?[...a.bukti,...unwrapped]:unwrapped;
        }
        if(res?.folder?.id)a.driveFolderId=res.folder.id;
        if(res?.folder?.url)a.driveFolderUrl=res.folder.url;
      }
    };
    const isUnknownBatchErr=err=>{
      const m=String(err?.message||err||"").toLowerCase();
      return /metode|method|tidak dikenal|unknown|tidak didukung|not found|unggahbuktibatch/.test(m);
    };

    const totalValid=valid.length;
    let okCount=0,uploadedDone=0,batchUnsupported=false;
    hpBuktiBusy(card,true,live?(totalValid>1?"Mengunggah ke Google Drive (0/"+totalValid+" berkas)...":"Mengunggah ke Google Drive..."):(totalValid>1?"Menyimpan bukti ("+totalValid+" berkas)...":"Menyimpan bukti..."),fmtNames(valid),25);

    if(live){
      for(const chunk of chunks){
        const activeSub=fmtNames(chunk);
        const targetDone=Math.min(totalValid,uploadedDone+chunk.length);
        const chunkMsg=totalValid===1
          ?"Mengunggah ke Google Drive..."
          :(chunk.length===totalValid
            ?("Mengunggah "+totalValid+" berkas ke Google Drive...")
            :(chunk.length===1
              ?("Mengunggah ke Google Drive ("+(uploadedDone+1)+" dari "+totalValid+" berkas)...")
              :("Mengunggah ke Google Drive ("+(uploadedDone+1)+"-"+targetDone+" dari "+totalValid+" berkas)...")));
        const chunkStartPct=25+(uploadedDone/totalValid)*70;
        hpBuktiBusy(card,true,chunkMsg,activeSub,chunkStartPct);
        if(chunk.length===1||batchUnsupported){
          for(const item of chunk){
            try{
              const res=await CEDCPilot.bridge(google,"unggahBukti",{activityId:a.id,...item});
              applyServerRes(res);
              okCount++;
            }catch(err){
              failed.push({fileName:String(item.fileName||"berkas"),error:cleanErr(err)});
            }finally{
              uploadedDone++;
              hpBuktiBusy(card,true,totalValid>1?"Mengunggah ke Google Drive ("+uploadedDone+"/"+totalValid+" berkas)...":"Mengunggah ke Google Drive...",String(item.fileName||""),25+(uploadedDone/totalValid)*70);
            }
          }
        }else{
          try{
            const res=await CEDCPilot.bridge(google,"unggahBuktiBatch",{activityId:a.id,items:chunk});
            applyServerRes(res);
            const hasBerhasil=Array.isArray(res?.berhasil);
            const hasGagal=Array.isArray(res?.gagal);
            if(hasBerhasil)okCount+=res.berhasil.length;
            else if(!hasGagal)okCount+=chunk.length;
            if(hasGagal){
              res.gagal.forEach(g=>{
                const fallbackName=typeof g?.index==="number"?chunk[g.index]?.fileName:"";
                failed.push({fileName:String(g?.fileName||fallbackName||"berkas"),error:cleanErr(g?.error||"Gagal diunggah.")});
              });
            }
            uploadedDone+=chunk.length;
            hpBuktiBusy(card,true,"Mengunggah ke Google Drive ("+uploadedDone+"/"+totalValid+" berkas)...",activeSub,25+(uploadedDone/totalValid)*70);
          }catch(err){
            if(isUnknownBatchErr(err)){
              batchUnsupported=true;
              for(const item of chunk){
                try{
                  const res=await CEDCPilot.bridge(google,"unggahBukti",{activityId:a.id,...item});
                  applyServerRes(res);
                  okCount++;
                }catch(seqErr){
                  failed.push({fileName:String(item.fileName||"berkas"),error:cleanErr(seqErr)});
                }finally{
                  uploadedDone++;
                  hpBuktiBusy(card,true,"Mengunggah ke Google Drive ("+uploadedDone+"/"+totalValid+" berkas)...",String(item.fileName||""),25+(uploadedDone/totalValid)*70);
                }
              }
            }else{
              const msg=cleanErr(err);
              chunk.forEach(item=>failed.push({fileName:String(item.fileName||"berkas"),error:msg}));
              uploadedDone+=chunk.length;
            }
          }
        }
        save();
      }
    }else{
      a.bukti=Array.isArray(a.bukti)?a.bukti:[];
      for(const item of valid){
        a.bukti.push({id:"ev-"+uuid().slice(0,8),activityId:a.id,unit:a.unit,category:item.category,fileName:item.fileName,mimeType:item.mimeType,sizeBytes:item.sizeBytes,driveFileId:"lokal-"+uuid().slice(0,8),driveUrl:"",thumbData:item.thumbData||"",uploadedBy:sess?.email||"lokal@cedc",uploadedAt:new Date().toISOString()});
        okCount++;
        uploadedDone++;
        hpBuktiBusy(card,true,totalValid>1?"Menyimpan bukti ("+uploadedDone+"/"+totalValid+" berkas)...":"Menyimpan bukti...",String(item.fileName||""),25+(uploadedDone/totalValid)*70);
      }
      save();
    }

    if(okCount===0&&failed.length){
      throw new Error(failed.length===1?failed[0].error:(failed.length+" berkas gagal diunggah: "+failed[0].fileName+" ("+failed[0].error+")"));
    }
    hpBuktiBusy(card,true,"Selesai mengunggah",okCount+" berkas tersimpan",100);
    hpRefreshBuktiCard(a.id);
    if(!failed.length&&!skippedCount){
      snack(totalFiles===1?"Bukti berhasil diunggah.":(okCount+" berkas bukti berhasil diunggah."));
    }else{
      const parts=[okCount+" berkas berhasil diunggah"];
      if(failed.length)parts.push(failed.length+" gagal: "+failed[0].fileName+" ("+failed[0].error+")");
      if(skippedCount)parts.push(skippedCount+" dilewati (maks. 20 sekaligus)");
      snack(parts.join(", ")+".");
    }
  }finally{
    if(input.isConnected)input.value="";
    hpBuktiBusy(card,false,"");
  }
}
async function hpHapusBukti(btn,evidenceId,top){
  const card=btn.closest("[data-hbukti-card]");
  const actId=card?.dataset.hbuktiAct||top?.id;
  const a=act(actId);
  if(!a||!related(a))throw new Error("Hanya PIC unit pemilik yang dapat menghapus bukti.");
  if(top&&$("#hpLap"))hpLaporSync(top);
  hpBuktiBusy(card,true,"Menghapus bukti...");
  try{
    if(live){
      const res=await CEDCPilot.bridge(google,"hapusBukti",{evidenceId});
      if(res?.activity&&res.activity.id){
        const idx=db.activities.findIndex(x=>x.id===res.activity.id);
        if(idx>=0)Object.assign(db.activities[idx],res.activity);
      }else{
        a.bukti=(Array.isArray(a.bukti)?a.bukti:[]).filter(x=>x&&x.id!==evidenceId);
      }
      save();
    }else{
      a.bukti=(Array.isArray(a.bukti)?a.bukti:[]).filter(x=>x&&x.id!==evidenceId);
      save();
    }
    hpRefreshBuktiCard(a.id);
    snack("Bukti dihapus.");
  }finally{
    hpBuktiBusy(card,false,"");
  }
}
async function hpPesertaTempelMasuk(top){
  if(!top||top.tempelBusy)return;
  hpLaporSync(top);
  const KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const teks=String(top.tempelTeks||$('[data-htempel-teks]')?.value||"").trim();
  if(!teks)throw new Error("Tempel minimal 1 baris atau pesan peserta terlebih dahulu.");
  let parsed=[],pakaiAi=false,catatan="";
  if(live){
    top.tempelBusy=true;hpOverlay();
    try{
      const r=await CEDCPilot.bridge(google,"uraiPesertaAi",{teks});
      if(Array.isArray(r?.peserta)){
        parsed=r.peserta;
        pakaiAi=!r.cadangan;
        catatan=String(r.catatan||"").replace(/[\u2013\u2014]/g,"-").trim();
      }
    }catch{
      parsed=KJ?.uraiTempelPeserta?KJ.uraiTempelPeserta(teks):[];
      catatan="Daftar dirapikan otomatis karena AI sedang tidak tersedia.";
    }finally{
      top.tempelBusy=false;
    }
  }else{
    parsed=KJ?.uraiTempelPeserta?KJ.uraiTempelPeserta(teks):[];
  }
  if($("#hpLap"))hpLaporSync(top);
  if(!parsed.length){
    hpOverlay();
    throw new Error("Belum ditemukan nama peserta yang bisa dirapikan. Coba periksa teks yang ditempel.");
  }
  top.peserta=(top.peserta||[]).filter(r=>String(r.nama||"").trim()||String(r.instansi||"").trim()||String(r.jabatan||"").trim());
  const seen=new Set(top.peserta.map(r=>(String(r.nama||"").trim()+"|"+String(r.instansi||"").trim()).toLowerCase()));
  let masuk=0;
  parsed.forEach(r=>{
    const nama=String(r.nama||"").replace(/[\u2013\u2014]/g,"-").trim().slice(0,120);
    const instansi=String(r.instansi||"").replace(/[\u2013\u2014]/g,"-").trim().slice(0,150);
    const jabatan=String(r.jabatan||"").replace(/[\u2013\u2014]/g,"-").trim().slice(0,100);
    if(!nama&&!instansi)return;
    const k=(nama+"|"+instansi).toLowerCase();
    if(seen.has(k))return;
    seen.add(k);
    top.peserta.push({id:"",nama,instansi,jabatan});
    masuk++;
  });
  top.tempelOpen=false;top.tempelTeks="";
  hpOverlay();
  if(typeof snack==="function"){
    snack(pakaiAi
      ?(masuk+" peserta dirapikan AI. Periksa kembali sebelum simpan.")
      :(catatan||(masuk+" peserta dimasukkan ke daftar.")));
  }
}
async function hpUsulanKirim(top){
  hpLaporSync(top);
  const u=top?.usulanDraft||{},CP=globalThis.CEDC_PUSTAKA,KJ=globalThis.CEDC_KEGIATAN_JENIS;
  const a=act(top?.id),p=a&&prg(a.program),actType=(p&&(p.activityType||KJ?.dariKatalog?.(p.id)))||"";
  const payload={unit,unit_id:unit,label:String(u.label||"").trim(),field_type:u.field_type||"number",unit_or_options:String(u.unit_or_options||"").trim(),activity_types:actType?[actType]:[],reason:String(u.reason||"").trim(),is_private:!!u.is_private};
  try{
    if(CP?.validasiUsulan)CP.validasiUsulan(payload);
    else if(payload.label.length<2||payload.reason.length<3)throw new Error("Isi nama isian dan alasan usulan dengan lengkap.");
  }catch(err){
    const eBox=$("#hpUsulanErr");if(eBox){eBox.textContent=String(err?.message||err);eBox.hidden=false;}else throw err;
    return;
  }
  if(live){
    const res=await CEDCPilot.bridge(google,"simpanUsulanIsian",payload);
    if(Array.isArray(res?.usulan))db.usulan=res.usulan;
  }else{
    db.usulan||=[];
    db.usulan.unshift({proposal_id:"usl-"+uuid().slice(0,8),proposed_by:sess?.email||"lokal@cedc",...payload,status:"pending",admin_note:"",approved_field_id:"",reviewed_by:"",reviewed_at:"",created_at:new Date().toISOString()});
    save();
  }
  if($("#hpLap"))hpLaporSync(top);
  top.usulanOpen=false;top.usulanDraft={label:"",field_type:"number",unit_or_options:"",reason:"",is_private:false};
  top.usulanMsg='Usulan "'+payload.label+'" terkirim dan menunggu persetujuan Admin CEDC.';
  hpOverlay();snack("Usulan isian terkirim ke Admin CEDC.");
}
async function hpTinjauUsulan(top,pid,decision){
  if(!isAdmin())throw new Error("Hanya Admin CEDC yang dapat meninjau usulan.");
  hpPustakaSync(top);
  const ed=top.editUsulan?.[pid]||{},adminNote=String(ed.admin_note||"").trim();
  if(decision==="rejected"&&!adminNote)throw new Error("Isi catatan Admin sebelum menolak usulan.");
  const edits=decision==="approved"?{label:String(ed.label||"").trim(),field_type:ed.field_type||"text",unit_or_options:String(ed.unit_or_options||"").trim(),activity_types:Array.isArray(ed.activity_types)?ed.activity_types:[],is_private:!!ed.is_private}:undefined;
  if(live){
    const res=await CEDCPilot.bridge(google,"tinjauUsulanIsian",{proposalId:pid,decision,adminNote,edits});
    if(Array.isArray(res?.pustaka))db.pustaka=res.pustaka;
    if(Array.isArray(res?.usulan))db.usulan=res.usulan;
  }else{
    const CP=globalThis.CEDC_PUSTAKA,u=(db.usulan||[]).find(x=>x.proposal_id===pid);if(!u)throw new Error("Usulan tidak ditemukan.");
    if(decision==="approved"){
      const merged={...u,...(edits||{})},v=CP?.validasiItemPustaka?CP.validasiItemPustaka(merged):merged;
      const used=new Set((db.pustaka||[]).map(x=>x.field_id));
      const fid=CP?.buatFieldId?CP.buatFieldId(v.label,used):String(v.label||"isian").toLowerCase().replace(/[^a-z0-9]+/g,"_");
      const item=CP?.normalisasiItem?CP.normalisasiItem({...v,field_id:fid,status:"active",sort_order:(db.pustaka||[]).length+1,created_by:sess?.email||"admin@lokal",updated_at:new Date().toISOString()}):{...v,field_id:fid,status:"active"};
      db.pustaka.push(item);u.approved_field_id=fid;
    }
    u.status=decision;u.admin_note=adminNote;u.reviewed_by=sess?.email||"admin@lokal";u.reviewed_at=new Date().toISOString();save();
  }
  delete top.editUsulan[pid];hpRender();snack(decision==="approved"?"Usulan disetujui dan masuk ke pustaka.":"Usulan ditolak.");
}
async function hpPustakaTambah(top){
  if(!isAdmin())throw new Error("Hanya Admin CEDC yang dapat menambah isian pustaka.");
  hpPustakaSync(top);
  const ad=top.addDraft||{},CP=globalThis.CEDC_PUSTAKA;
  const sortOrder=(db.pustaka||[]).reduce((mx,x)=>Math.max(mx,Number(x.sort_order)||0),0)+1;
  const raw={label:String(ad.label||"").trim(),field_type:ad.field_type||"number",unit_or_options:String(ad.unit_or_options||"").trim(),activity_types:Array.isArray(ad.activity_types)?ad.activity_types:[],is_private:!!ad.is_private,status:"active",sort_order:sortOrder};
  if(CP?.validasiItemPustaka)CP.validasiItemPustaka(raw);
  else if(!raw.label)throw new Error("Isi nama isian.");
  if(live){
    const res=await CEDCPilot.bridge(google,"simpanPustakaIsian",{item:raw});
    if(Array.isArray(res?.pustaka))db.pustaka=res.pustaka;
  }else{
    const used=new Set((db.pustaka||[]).map(x=>x.field_id));
    const fid=CP?.buatFieldId?CP.buatFieldId(raw.label,used):String(raw.label).toLowerCase().replace(/[^a-z0-9]+/g,"_");
    const item=CP?.normalisasiItem?CP.normalisasiItem({...raw,field_id:fid,created_by:sess?.email||"admin@lokal",updated_at:new Date().toISOString()}):{...raw,field_id:fid};
    db.pustaka.push(item);save();
  }
  top.addOpen=false;top.addDraft={label:"",field_type:"number",unit_or_options:"",activity_types:[],is_private:false};
  hpOverlay();snack("Isian baru ditambahkan ke pustaka aktif.");
}
async function hpPustakaToggle(fid){
  if(!isAdmin())throw new Error("Hanya Admin CEDC yang dapat mengubah pustaka.");
  const item=pustakaById(fid);if(!item)return;
  const nextStatus=item.status==="active"?"archived":"active";
  if(live){
    const res=await CEDCPilot.bridge(google,"simpanPustakaIsian",{item:{...item,status:nextStatus},expectedUpdatedAt:item.updated_at||""});
    if(Array.isArray(res?.pustaka))db.pustaka=res.pustaka;
  }else{
    item.status=nextStatus;item.updated_at=new Date().toISOString();save();
  }
  hpOverlay();snack(nextStatus==="archived"?"Isian diarsipkan.":"Isian diaktifkan kembali.");
}
hpRoot.addEventListener("click",async e=>{
  if(Date.now()<hpNoClick){e.preventDefault();e.stopPropagation();return;}
  const t=e.target.closest("button,[data-hopen-a],[data-hslot],[data-hprog],[data-hlapor]");if(!t||t.disabled||!hpRoot.contains(t))return;
  if(t.matches("label *")&&t.tagName!=="BUTTON")return;
  try{await hpClick(t,e);}catch(err){hpFail(err);}finally{hpNest=false;}
});
function hpNumRenumberAfter(tail,startNum){
  if(!tail)return "";
  let n=startNum;
  return tail.split("\n").map(line=>{
    const m=line.match(/^(\d+)(\.\s.*)$/);
    if(m)return (n++)+m[2];
    return line;
  }).join("\n");
}
hpRoot.addEventListener("focusout",e=>{
  const el=e.target;
  if(!el||!el.matches("textarea[data-hnum-list]"))return;
  const cleaned=typeof hpRapikanBernomor==="function"?hpRapikanBernomor(el.value):el.value.trim();
  if(cleaned!==el.value){
    el.value=cleaned;
    el.dispatchEvent(new Event("input",{bubbles:true}));
  }
});
hpRoot.addEventListener("keydown",e=>{
  if((e.key==="Enter"||e.key===" ")&&e.target.matches("[role=button]:not(button),div[data-hprog]")){e.preventDefault();e.target.click();return;}
  const el=e.target;
  if(!el||!el.matches("textarea[data-hnum-list]")||e.isComposing)return;
  if(el.value===""&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key!==" "&&!/^\d$/.test(e.key)){
    el.value="1. ";
    try{el.setSelectionRange(3,3);}catch{}
    return;
  }
  if(e.key==="Enter"&&!e.shiftKey){
    e.preventDefault();
    const v=el.value,s=el.selectionStart??v.length,en=el.selectionEnd??v.length;
    const before=v.slice(0,s),after=v.slice(en);
    const lastNl=before.lastIndexOf("\n");
    const lineStart=lastNl+1,curLine=before.slice(lineStart);
    const m=curLine.match(/^(\d+)\.\s*(.*)$/);
    let nextVal="",caret=0;
    if(m&&!m[2].trim()&&!after.trim()){
      nextVal=lastNl>=0?before.slice(0,lastNl):"";
      caret=nextVal.length;
    }else if(m){
      const nextNum=Number(m[1])+1;
      const ins="\n"+nextNum+". ";
      const nlIdx=after.indexOf("\n");
      let tail=after;
      if(nlIdx>=0){
        tail=after.slice(0,nlIdx+1)+hpNumRenumberAfter(after.slice(nlIdx+1),nextNum+1);
      }
      nextVal=before+ins+tail;
      caret=before.length+ins.length;
    }else{
      const prevLines=before.split("\n");
      let lastNum=0;
      for(let i=prevLines.length-1;i>=0;i--){
        const pm=prevLines[i].match(/^(\d+)\.\s/);
        if(pm){lastNum=Number(pm[1]);break;}
      }
      if(lastNum>0){
        const nextNum=lastNum+1;
        const ins="\n"+nextNum+". ";
        const nlIdx=after.indexOf("\n");
        let tail=after;
        if(nlIdx>=0){
          tail=after.slice(0,nlIdx+1)+hpNumRenumberAfter(after.slice(nlIdx+1),nextNum+1);
        }
        nextVal=before+ins+tail;
        caret=before.length+ins.length;
      }else{
        const prefix="1. ",ins="\n2. ";
        nextVal=prefix+before+ins+after;
        caret=prefix.length+before.length+ins.length;
      }
    }
    el.value=nextVal;
    try{el.setSelectionRange(caret,caret);}catch{}
    el.dispatchEvent(new Event("input",{bubbles:true}));
  }else if(e.key==="Backspace"&&el.selectionStart===el.selectionEnd){
    const v=el.value,s=el.selectionStart??0;
    const before=v.slice(0,s),after=v.slice(s);
    const lastNl=before.lastIndexOf("\n"),curLine=before.slice(lastNl+1);
    const m=curLine.match(/^(\d+)\.\s$/);
    if(m){
      e.preventDefault();
      const num=Number(m[1]);
      if(lastNl<0){
        el.value=after;
        try{el.setSelectionRange(0,0);}catch{}
      }else{
        const nlIdx=after.indexOf("\n");
        let tail=after;
        if(nlIdx>=0){
          tail=after.slice(0,nlIdx+1)+hpNumRenumberAfter(after.slice(nlIdx+1),num);
        }
        const head=before.slice(0,lastNl);
        el.value=head+tail;
        try{el.setSelectionRange(head.length,head.length);}catch{}
      }
      el.dispatchEvent(new Event("input",{bubbles:true}));
    }
  }
});
document.addEventListener("keydown",e=>{if(hpMode&&e.key==="Escape"&&hpTop())hpBack(1);});
hpScrim.addEventListener("click",()=>hpBack(1));
hpRoot.addEventListener("input",e=>{
  const f=e.target.form,top=hpTop();
  if(f?.id==="hpForm")hpBuatSync(f);
  else if(f?.id==="hpRep")hpRepSync(f);
  else if(f?.id==="hpProg"&&e.target.name==="name"){pdraft.name=e.target.value;}
  else if(e.target.matches("[data-hex-search]")&&top){hpLaporSync(top);top.extraSearch=e.target.value;const box=$("#hpExtraPickList");if(box){const a=act(top.id),p=a&&prg(a.program),KJ=globalThis.CEDC_KEGIATAN_JENIS,actType=(p&&(p.activityType||KJ?.dariKatalog?.(p.id)))||"dokumen";box.innerHTML=p?hpExtraPickListHtml(top,p,actType):"";}}
  else if(e.target.closest("#hpPustaka")&&top){hpPustakaSync(top);}
  else if(f?.id==="hpLap"){hpLaporSync(top);const s=e.target.parentElement.querySelector('[data-hshow="actual"]');if(s&&e.target.value){const v=e.target.value;s.textContent=HARI[dow(v)]+", "+dnum(v)+" "+BULAN[mnum(v)]+" "+v.slice(0,4);}}
  else if(e.target.matches("[data-heks-ringkas]")&&top){top.ringkasanEksekutif=String(e.target.value||"").slice(0,1200);const cnt=$("[data-heks-ai-count]");if(cnt)cnt.textContent=top.ringkasanEksekutif.length+"/1200";}
  else if(e.target.id==="hpQ"&&top){top.q=e.target.value;$("#hpQres").innerHTML=hpCariHasil(fold(top.q.trim()));clearTimeout(hpQT);hpQT=setTimeout(hpReplace,400);}
});
hpRoot.addEventListener("change",e=>{
  const f=e.target.form,top=hpTop();
  if(f?.id==="hpProg"&&e.target.matches("[data-hsat-sel]")){
    const el=e.target.closest(".hied"),x=el&&pdraft?.inds[+el.dataset.hidx];if(!x)return;
    hpProgSync(f);
    if(e.target.value){x.measure=e.target.value;x.lastStd=e.target.value;x.customSatuan=false;}
    hpOverlay();
  }else if(f?.id==="hpLap"&&e.target.matches("[data-hekst-tog]")){
    if(!top)return;
    hpLaporSync(top);
    top.adaEksternal=!!e.target.checked;
    if(top.adaEksternal&&(!Array.isArray(top.peserta)||!top.peserta.length))top.peserta=[{id:"",nama:"",instansi:"",jabatan:""}];
    hpOverlay();
  }else if(f?.id==="hpLap"&&e.target.matches("[data-husulan-type]")){
    if(!top)return;
    hpLaporSync(top);hpOverlay();
  }else if(e.target.closest("#hpPustaka")&&top){
    hpPustakaSync(top);
    if(e.target.matches("[data-husulan-edit-type],[data-hpust-new-type]"))hpOverlay();
  }else if(e.target.matches("[data-hbukti-file]")){
    hpUnggahBuktiInput(e.target,top).catch(hpFail);
  }else if(e.target.matches("[data-heks-unit]")&&top){
    top.eksporUnit=e.target.value;
    top.eksporResult=null;
    top.ringkasanEksekutif="";
    top.ringkasanBusy=false;
    top.ringkasanStatus="";
    top.ringkasanCadangan=false;
    top.ringkasanCatatan="";
    top.ringkasanErr="";
    top.ringkasanKey=e.target.value+"|"+(top.m||hs.m);
    hpOverlay();
  }
});
// Kotak tanggal/jam: ketuk di mana saja membuka pemilih bawaan HP.
hpRoot.addEventListener("click",e=>{const i=e.target.closest(".fl")?.querySelector("input.ov");if(i&&e.target!==i&&!e.target.closest("label input.ov")&&!e.target.closest(".tv")){try{i.showPicker?.();}catch{}}});
/* geser: kartu kegiatan ke kanan = Lapor; pita minggu, kolom jam, dan kisi bulan ke kiri/kanan = pindah tanggal */
let hpSw=null;
hpRoot.addEventListener("pointerdown",e=>{
  if(e.button)return;const row=e.target.closest("[data-hswipe]"),nav=e.target.closest("[data-hswipe-nav]");
  if(row||nav)hpSw={x:e.clientX,y:e.clientY,row,nav,el:row?$(".hev",row):null,dx:0,lock:"",pts:[[e.timeStamp,e.clientX]],lx:e.clientX,lt:e.timeStamp};
});
hpRoot.addEventListener("pointermove",e=>{
  if(!hpSw)return;const dx=e.clientX-hpSw.x,dy=e.clientY-hpSw.y;
  if(!hpSw.lock&&(Math.abs(dx)>10||Math.abs(dy)>10))hpSw.lock=Math.abs(dx)>Math.abs(dy)*1.3?"x":"y";
  if(hpSw.lock!=="x")return;hpSw.dx=dx;hpSw.lx=e.clientX;hpSw.lt=e.timeStamp;hpSw.pts.push([e.timeStamp,e.clientX]);if(hpSw.pts.length>6)hpSw.pts.shift();
  if(!hpSw.el&&hpSw.nav)hpNavMove(hpSw,dx);
  if(hpSw.el){const v=Math.max(0,Math.min(dx,130));hpSw.el.style.transform="translateX("+v+"px)";hpSw.row.classList.toggle("go",v>90);}
});
const hpSwEnd=()=>{
  const s=hpSw;hpSw=null;if(!s||s.lock!=="x")return;
  hpNoClick=Date.now()+350;
  if(s.el){s.el.style.transform="";s.row.classList.remove("go");if(s.dx>90)hpOpen("lapor",{id:s.row.dataset.hswipe});return;}
  hpNavEnd(s);
};
hpRoot.addEventListener("pointerup",hpSwEnd);hpRoot.addEventListener("pointercancel",()=>{if(hpSw?.el)hpSw.el.style.transform="";if(hpSw?.nav)hpSw.nav.style.transform="";hpSw=null;});

// ===== hp/10_lebar.js
// Versi web (layar 900 px ke atas) di atas mesin yang sama dengan versi HP. (c) CEDC UNPRI.
// Rujukan wajib: artifak "Rujukan visual web portal CEDC" (7 Des 2026, revisi 1 dan 2).
// Isi: laci kiri (Kegiatan baru, menu, kalender kecil, filter unit), kolom kanan Hari ini, kepala Agenda, tabel Laporan.
let hpTindOff=false;
function hpIsoWeek(d){
  const t=new Date(d+"T00:00:00Z"),k=(t.getUTCDay()+6)%7;t.setUTCDate(t.getUTCDate()-k+3);
  const y=new Date(Date.UTC(t.getUTCFullYear(),0,4));return 1+Math.round(((t-y)/864e5-3+((y.getUTCDay()+6)%7))/7);
}
function hpDrawer(){
  const w=hpW(),nb=$("#hpNb"),dx=$("#hpDx"),n=w&&!denied?hpTodo().n:0;
  $("#hpNew").hidden=!w||!owned()||!!denied;if(w)akunPill();
  nb.hidden=!n;nb.textContent=n||"";
  dx.innerHTML=w&&hs.s==="agenda"&&recordsLoaded&&!denied?hpMini(hs.d)+hpUnitList():"";
}
function hpMini(d){
  const ym=d.slice(0,7),start=monStart(ym+"-01"),td=today(),ws=monStart(d);
  let h='<div class="hrl">Kalender</div><div class="hmini"><div class="hmh2"><b>'+fMonth(ym)+'</b><button type="button" class="hib" data-hmini="-1" aria-label="Bulan sebelumnya">'+J.back+'</button><button type="button" class="hib" data-hmini="1" aria-label="Bulan berikutnya">'+J.chr+'</button></div><div class="hmg2">'+["S","S","R","K","J","S","M"].map(x=>'<i>'+x+'</i>').join("");
  for(let i=0;i<42;i++){
    const x=add(start,i);if(i===35&&x.slice(0,7)!==ym)break;
    const cls=[x.slice(0,7)!==ym?"o":"",x>=ws&&x<add(ws,7)&&hs.v!=="bulan"?"wk":"",x===td?"td":"",x===d?"on":""].filter(Boolean).join(" ");
    h+='<button type="button" class="'+cls+'" data-hday="'+x+'" aria-label="'+fDay(x)+'">'+dnum(x)+'</button>';
  }
  return h+'</div></div>';
}
function hpUnitList(){
  return '<div class="hrl">Unit</div>'+UNITS.map(u=>{const on=!off.has(u);return '<button type="button" class="huf" data-hunitx="'+u+'" role="checkbox" aria-checked="'+on+'" title="'+esc(UNAME[u])+'"><span class="cb" style="--c:'+cv(u)+'">'+(on?J.ok:"")+'</span>'+u+'</button>';}).join("");
}
function hpUnitToggle(u){off.has(u)?off.delete(u):off.add(u);if(off.size>=UNITS.length)off.clear();ls.set(FKEY,[...off]);hpRender();}

/* Hari ini: kolom kanan (Perlu tindakan, cincin laporan bulan, Pekan ini) */
function hpTodoItems(t){
  const td=today(),it=[];
  const lap=a=>'data-hlapor="'+esc(a.id)+'"',buka=a=>'data-hopen-a="'+esc(a.id)+'"';
  t.lapor.forEach(a=>{
    const late=HPL.dayDiff(a.day,td);
    const remind=late>=3?' · <span class="hp-remind-tag" data-hremind-tag>Pengingat 3 hari</span>':'';
    it.push([a.title,esc(a.day===td?"Hari ini · selesai "+hm(a.end):fShort(a.day))+(late>0?' · <em class="late">lewat '+late+' hari</em>':'')+remind,hpAb("Lapor",lap(a),true),lap(a)]);
  });
  t.prog.forEach(x=>{const at='data-hprog="'+esc(x.p.id)+'" data-hmo="'+t.mo+'"';it.push([x.p.name,x.k.filled?x.k.filled+" dari "+x.k.n+" diisi":"Belum diisi · tenggat 5 "+B3[mnum(addMonth(t.mo,1)+"-01")],hpAb(x.k.filled?"Lengkapi":"Isi",at),at]);});
  t.und.forEach(a=>it.push([a.title,"Undangan kalender · tamu luar",hpAb("Catat",buka(a)),buka(a)]));
  t.cek.forEach(a=>it.push([a.title,a.published?"Belum terhubung ke program":"Belum terbit",hpAb("Buka",buka(a)),buka(a)]));
  return it;
}
function hpHariKanan(){
  let h="";
  if(owned()){
    const t=hpTodo(),it=hpTodoItems(t).slice(0,3);
    h+='<div class="wcard tc"><div class="wch"><span class="n">'+t.n+'</span><span class="bd"><b>Perlu tindakan</b><small>'+(t.n?"Menunggu Anda":"Semua beres")+'</small></span>'+(t.n?'<button type="button" class="hlink" data-hgo="tindakan">Lihat semua'+J.chr+'</button>':'')+'</div>'+it.map(([ti,sub,btn,at])=>'<div class="wti act" role="button" tabindex="0" '+at+'><span class="bd"><b>'+esc(ti)+'</b><small>'+sub+'</small></span>'+btn+'</div>').join("")+'</div>';
  }
  const mo=hpReportMonth(),ps=progsDue(mo),done=ps.filter(p=>reportOf(p,mo)).length,dl=addMonth(mo,1)+"-05";
  h+='<div class="wcard rc">'+hpRing(done,ps.length)+'<div><b>Laporan '+BULAN[mnum(mo+"-01")]+'</b><small>'+done+' dari '+ps.length+' terlapor · tenggat '+dnum(dl)+' '+B3[mnum(dl)]+'</small><button type="button" class="hlink" data-hgo="laporan" data-hm="'+mo+'">Buka laporan'+J.chr+'</button></div></div>';
  const ws=monStart(today()),list=pub().filter(a=>a.status!=="cancelled");
  h+='<div class="wcard wk"><div class="hrl">Pekan ini</div><div class="wwk">'+Array.from({length:7},(_,i)=>{const x=add(ws,i),us=[...new Set(onDay(list,x).map(a=>a.unit))].slice(0,3);
    return '<button type="button" class="'+(x===today()?"td":"")+'" data-hgo="agenda" data-hd="'+x+'" aria-label="'+fDay(x)+'"><span>'+H3[dow(x)]+'</span><b>'+dnum(x)+'</b><i>'+us.map(u=>hpDot(cv(u))).join("")+'</i></button>';}).join("")+'</div></div>';
  return h;
}

/* Agenda: kepala tanggal dan tampilan */
function hpAgendaHead(v,d){
  const lbl=v==="bulan"?"":v==="hari"?fDay(d):"Minggu "+hpIsoWeek(d);
  return '<div class="wah"><button type="button" class="hob" data-hday="'+today()+'">Hari ini</button><button type="button" class="hib" data-hshift="-1" aria-label="Sebelumnya">'+J.back+'</button><button type="button" class="hib" data-hshift="1" aria-label="Berikutnya">'+J.chr+'</button><h1 class="wat">'+fMonth(d.slice(0,7))+'</h1><span class="wwn">'+esc(lbl)+'</span><span class="sp"></span><div class="hseg wseg" role="group" aria-label="Tampilan">'+HPV.map(x=>'<button type="button" data-hview="'+x+'" aria-pressed="'+(x===v)+'">'+(x==="jadwal"?"Daftar":x[0].toUpperCase()+x.slice(1))+'</button>').join("")+'</div></div>';
}
// Kolom pekan: 7 hari, atau 5 hari kerja saat panel kanan terbuka (rujukan web).
function hpWeekDays(d){const t=hpTop(),side=hpW()&&t&&!HPFULL.includes(t.o),cl=document.body.classList,room=innerWidth-(side?parseInt(document.body.style.getPropertyValue("--pw"))||440:0)-(cl.contains("rail")?88:272);/* sama dengan hpLayout (aturan UI 1) */return Array.from({length:side&&room<1100?5:7},(_,i)=>add(monStart(d),i));}
function hpGridHead(days){
  const td=today(),list=pub().filter(a=>a.status!=="cancelled");
  return '<div class="hgh"><span class="tz">GMT+7</span>'+days.map(x=>{const us=[...new Set(onDay(list,x).map(a=>a.unit))].slice(0,3);
    return '<button type="button" class="'+(x===td?"td":"")+'" data-hday-v="'+x+'" aria-label="'+fDay(x)+'"><span>'+H3[dow(x)]+'</span><b>'+dnum(x)+'</b><i>'+us.map(u=>hpDot(cv(u))).join("")+'</i></button>';}).join("")+'</div>';
}

/* Laporan: tabel program */
function hpLaporanW(){
  const mo=hs.m,cur=today().slice(0,7),ps=progsDue(mo),all=unit==="ANALIS";
  const pBtn=hpPustakaBtn(),eBtn=hpEksporBtn();
  const act0=(eBtn||"")+(pBtn||"")+(owned()?'<button type="button" class="hfill" data-hact="program-baru">'+J.plus+'Program baru</button>':all?'<button type="button" class="hob" data-hact="export">Unduh tabel BI</button>':"");
  let h='<section class="hpg wl"><div class="wph"><div><h1 class="h1">Laporan</h1><p class="hsub">Program bulanan '+(all?"CEDC, semua unit":esc(unit))+'</p></div>'+(act0?'<div class="wph-acts">'+act0+'</div>':"")+'</div>';
  const months=Array.from({length:7},(_,i)=>addMonth(cur,i-5));if(!months.includes(mo))months.unshift(mo);
  h+='<div class="hmon wmon" id="hpMon">'+months.map(x=>{const px=progsDue(x),ok=px.length&&px.every(p=>reportOf(p,x));return '<button type="button" data-hmonth="'+x+'" aria-pressed="'+(x===mo)+'">'+(ok&&x!==mo?J.ok:"")+(x===mo||x.slice(0,4)!==cur.slice(0,4)?fMonth(x):BULAN[mnum(x+"-01")])+'</button>';}).join("")+'</div>';
  if(!recordsLoaded||(live&&!cloudReady&&cloudMsg.startsWith("Memuat")))return h+skel(5)+'</section>';
  if(programs().length&&!ps.length)return h+hpEmpty("Tidak ada program wajib lapor","Program "+(all?"CEDC":"unit ini")+" tidak dijadwalkan "+fMonth(mo)+" dan belum punya kegiatan terhubung.")+jadwalOff(mo)+'</section>';
  if(!ps.length)return h+hpEmpty("Belum ada program",owned()?"Buat program lewat tombol Program baru. Program tidak perlu punya agenda.":"Belum ada program terdaftar.")+'</section>';
  const st=ps.map(p=>({p,...hpProgStat(p,mo)})),done=st.filter(x=>x.r).length,miss=st.filter(x=>!x.k.done).length,dl=addMonth(mo,1)+"-05",dlT=dnum(dl)+" "+B3[mnum(dl)];
  const inMo=db.activities.filter(a=>a.published&&a.status!=="cancelled"&&a.kind!=="draft"&&a.day.slice(0,7)===mo&&(all||a.unit===unit)),lk=inMo.filter(a=>a.program).length;
  h+='<div class="wsum"><div class="wcard rc">'+hpRing(done,ps.length)+'<div><b>'+done+' dari '+ps.length+' terlapor</b><small>Tenggat '+dlT+' '+dl.slice(0,4)+(dl<today()&&miss?' · <em class="late">lewat</em>':'')+'</small></div></div>';
  h+='<div class="wcard"><small>Program masih perlu diisi</small><b class="big">'+miss+'</b></div><div class="wcard"><small>Kegiatan bulan ini terhubung ke program</small><b class="big">'+lk+'</b><span class="of">dari '+inMo.length+'</span></div></div>';
  h+='<div class="wtl"><div class="hsec"><span>Program</span><span></span></div>'+'<div class="hleg">'+hpDot("","sd ok")+'≥ 100%'+hpDot("","sd wt")+'60–99%'+hpDot("","sd lt")+'< 60%'+hpDot("","sd none")+'belum diisi</div></div>';
  h+='<div class="wtab" role="table"><div class="wtr th" role="row"><span>Program</span><span>Capaian</span><span>Kelengkapan</span><span>Status</span><span></span></div>';
  h+=st.map(x=>{
    const can=owned()&&x.p.unit===unit,cap=x.pc!==null?hpDot("","sd "+HPL.dotCls(x.pc))+'<b>'+x.pc+'%</b>':hpDot("","sd none")+'<span>'+(x.r?"Tanpa angka":"Belum diisi")+'</span>';
    const stt=x.k.done?'<span class="mut">Tersimpan</span>':'<em class="late">tenggat '+dlT+'</em>';
    return '<div class="wtr" role="row" data-hprog="'+esc(x.p.id)+'" data-hmo="'+mo+'" tabindex="0"><span class="pn"><b>'+esc(x.p.name)+'</b><small>'+(all?hpU(x.p.unit)+' · ':'')+(x.acts?x.acts+" kegiatan":"belum ada kegiatan")+'</small></span><span class="cp">'+cap+'</span><span><span class="hlab">'+x.k.label+'</span></span><span>'+stt+'</span><span class="ac">'+(can&&!x.k.done?'<span class="hob sm">Lengkapi</span>':'<span class="hl2">Buka</span>')+'</span></div>';
  }).join("")+'</div>'+jadwalOff(mo);
  if(cloudMsg&&!cloudMsg.startsWith("Tersimpan")&&live)h+='<p class="hhint">'+esc(cloudMsg)+'</p>';
  return h+'</section>';
}
// Perlu tindakan versi web: baris pertama langsung terbuka di kartu kerja kanan; setelah disimpan, baris berikutnya.
function hpTindAuto(){
  if(!hpW()||hs.s!=="tindakan"||hs.st.length||hpTindOff||!owned()||!recordsLoaded)return;
  const t=hpTodo(),a=t.lapor[0]||t.cek[0]||t.und[0];if(!a)return;
  hs={...hs,st:[t.lapor[0]?{o:"lapor",id:a.id}:{o:"detail",id:a.id}]};hpPush();hpOverlay();hpMain.innerHTML=hpTindakan();
}

// ===== hp/11_gerak.js
// Versi HP: gerak dan sentuhan (masukan Ilman 8 Des: "sehalus aplikasi iPhone"). (c) CEDC UNPRI.
// 1. Lembar bawah bisa ditarik: turun untuk menutup, naik untuk tinggi penuh. Pegangan bukan pajangan.
// 2. Pita minggu, kolom jam, dan kisi bulan bergeser mengikuti jari lalu meluncur ke tanggal berikutnya.
// 3. Lembar dan halaman penuh keluar dengan animasi (bayangan yang meluncur turun), bukan hilang mendadak.
const hpRM=matchMedia("(prefers-reduced-motion: reduce)");
const HPEASE="cubic-bezier(.32,.72,0,1)";
function hpAnim(el,frames,ms=280,ease=HPEASE){
  if(!el?.animate||hpRM.matches)return Promise.resolve();
  return el.animate(frames,{duration:ms,easing:ease,fill:"forwards"}).finished.catch(()=>{});
}
/* bayangan keluar: salinan lembar meluncur turun halus (GPU translate3d), sementara lembar asli langsung siap dipakai lagi */
let hpNoGhost=false;
function hpGhost(box,how){
  if(hpNoGhost||hpRM.matches||!box.innerHTML)return;
  const g=box.cloneNode(true);g.removeAttribute("id");g.hidden=false;g.setAttribute("aria-hidden","true");g.inert=true;
  g.classList.add("hghost");g.style.transform=box.style.transform||"translate3d(0,0,0)";hpRoot.appendChild(g);
  const sc=how==="sheet"?hpScrim.cloneNode(false):null;
  if(sc){sc.removeAttribute("id");sc.hidden=false;sc.classList.add("hghost");hpRoot.insertBefore(sc,g);hpAnim(sc,[{opacity:hpScrim.style.opacity||1},{opacity:0}],260,HPEASE).then(()=>sc.remove());}
  const from=g.style.transform||"translate3d(0,0,0)";
  hpAnim(g,how==="sheet"?[{transform:from},{transform:"translate3d(0,100%,0)"}]:[{opacity:1,transform:"translate3d(0,0,0)"},{opacity:0,transform:"translate3d(24px,0,0)"}],how==="sheet"?290:220,HPEASE).then(()=>g.remove());
}

/* 1. lembar bawah ditarik (revisi 8 Des, aturan UI 9 sampai 11)
   Akar masalah versi sebelumnya: (a) tinggi lembar hanya dua keadaan (biasa/max), jadi tidak bisa berhenti di tengah;
   (b) penangan pointer kalah oleh gulir bawaan (touch-action pan-y memicu pointercancel), jadi isi lembar tidak bisa
   dipakai menarik; (c) tarikan ke atas memakai translateY negatif sehingga dasar lembar terangkat dan terpotong.
   Sekarang: tinggi lembar (px) mengikuti jari, dasar selalu menempel di bawah layar, lepas jari = tahap terdekat
   (HPL.tahap/tarik/lepas). Sentuhan memakai touch event non-pasif agar bisa mengambil alih gulir isi bila perlu. */
let hpDr=null;
const hpTs=()=>{const b=$(".hs-b",hpSheet),f=$(".hs-f",hpSheet),g=$(".hgrabz",hpSheet);
  const alami=(g?.offsetHeight||0)+(b?b.scrollHeight:0)+(f?.offsetHeight||0);return HPL.tahap(hpRoot.clientHeight||innerHeight,alami);};
function hpDrMulai(y,t,el){
  if(hpW()||hpSheet.hidden)return;
  hpDr={y,t,grab:!!el.closest(".hgrabz")||y-hpSheet.getBoundingClientRect().top<40,b:$(".hs-b",hpSheet),
    h0:hpSheet.offsetHeight,ts:hpTs(),lock:"",pts:[[t,y]],h:hpSheet.offsetHeight,turun:0};
}
// Kapan sentuhan menggerakkan lembar, bukan menggulir isi: dari pegangan selalu; dari isi bila menarik turun saat isi
// sudah di paling atas, atau menarik naik saat lembar belum setinggi maksimum.
function hpDrPutus(dy){
  const d=hpDr,max=d.ts[d.ts.length-1];
  if(d.grab)return true;
  if(dy>0)return !d.b||d.b.scrollTop<=0;
  return d.h0<max-2;
}
function hpDrGerak(y,t){
  const d=hpDr;if(!d)return false;const dy=y-d.y;
  if(!d.lock){if(Math.abs(dy)<6)return false;d.lock=hpDrPutus(dy)?"y":"no";if(d.lock==="y"){d.y=y;hpSheet.classList.add("drag");hpScrim.classList.add("drag");}}
  if(d.lock!=="y")return false;
  d.pts.push([t,y]);if(d.pts.length>6)d.pts.shift();
  const r=HPL.tarik(d.h0-(y-d.y),d.ts);d.h=r.h;d.turun=r.turun;
  if(r.turun>0){
    // Saat menarik turun di bawah tahap terendah, gerakkan seluruh kartu lewat GPU translate3d (tanpa layout thrash).
    if(hpSheet.style.height!==r.h+"px")hpSheet.style.height=r.h+"px";
    hpSheet.style.transform="translate3d(0,"+r.turun+"px,0)";
    hpScrim.style.opacity=String(Math.max(.08,1-r.turun/Math.max(220,d.h)));
  }else{
    hpSheet.style.height=r.h+"px";
    hpSheet.style.transform="translate3d(0,0,0)";
    hpScrim.style.opacity="1";
  }
  return true;
}
function hpDrSelesai(t){
  const d=hpDr;hpDr=null;if(!d||d.lock!=="y")return;
  hpSheet.classList.remove("drag");hpScrim.classList.remove("drag");hpNoClick=Date.now()+350;
  const [t0,y0]=d.pts[0],[t1,y1]=d.pts[d.pts.length-1],v=(y0-y1)/Math.max(1,t1-t0);// px/md, positif = naik
  const hasil=HPL.lepas(d.h-d.turun,v,d.ts);
  if(hasil==="tutup"){hpTutupGeser(d.h,d.turun,v);return;}
  // Biarkan CSS transition cubic-bezier(.32,.72,0,1) meluncurkan transform & height kembali dengan mulus (tanpa patah).
  hpSheet.style.transform="translate3d(0,0,0)";hpScrim.style.opacity="";
  hpSheet.style.height=hasil+"px";
}
function hpTutupGeser(hNow,turunNow,v=0){// luncurkan halus sampai bawah mengikuti kecepatan jari, lalu kembali satu langkah riwayat
  const cur=hpSheet.style.transform||"translate3d(0,0,0)";
  const sisa=Math.max(80,(hNow||hpSheet.offsetHeight||360)-(turunNow||0));
  const dur=Math.round(Math.max(190,Math.min(320,sisa/Math.max(.75,Math.abs(v)))));
  hpAnim(hpScrim,[{opacity:hpScrim.style.opacity||1},{opacity:0}],dur,HPEASE);
  hpAnim(hpSheet,[{transform:cur},{transform:"translate3d(0,100%,0)"}],dur,HPEASE).then(()=>{
    hpNoGhost=true;if(hs.s==="tindakan"&&hs.st.length===1)hpTindOff=true;
    hpBack(1,()=>{hpNoGhost=false;hpSheetReset();if(!hpSheet.hidden)hpAnim(hpSheet,[{transform:"translate3d(0,100%,0)"},{transform:"translate3d(0,0,0)"}],300,HPEASE).then(hpSheetReset);});
  });
}
function hpSheetReset(){hpSheet.getAnimations?.().forEach(a=>a.cancel());hpSheet.classList.remove("drag");hpSheet.style.transform="";hpScrim.getAnimations?.().forEach(a=>a.cancel());hpScrim.classList.remove("drag");hpScrim.style.opacity="";}
// Lembar baru selalu mulai dari tinggi isinya (tidak mewarisi tinggi lembar sebelumnya).
function hpSheetBaru(){hpSheet.style.height="";hpSheetReset();}
const hpDrBoleh=el=>!el.closest("textarea,select,input[type=range],.hseg,.hchips");
hpSheet.addEventListener("touchstart",e=>{if(e.touches.length===1&&hpDrBoleh(e.target))hpDrMulai(e.touches[0].clientY,e.timeStamp,e.target);else hpDr=null;},{passive:true});
hpSheet.addEventListener("touchmove",e=>{if(hpDr&&e.touches.length===1&&hpDrGerak(e.touches[0].clientY,e.timeStamp)&&e.cancelable)e.preventDefault();},{passive:false});
hpSheet.addEventListener("touchend",e=>hpDrSelesai(e.timeStamp));
hpSheet.addEventListener("touchcancel",e=>hpDrSelesai(e.timeStamp));
// Tetikus (layar sempit di laptop): pointer hanya untuk mouse, sentuhan sudah ditangani di atas.
hpSheet.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&!e.button&&hpDrBoleh(e.target)&&!e.target.closest("input,button,a"))hpDrMulai(e.clientY,e.timeStamp,e.target);});
addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&hpDr)hpDrGerak(e.clientY,e.timeStamp);});
addEventListener("pointerup",e=>{if(e.pointerType==="mouse")hpDrSelesai(e.timeStamp);});
// Pegangan dengan papan ketik/ketuk: naik satu tahap; dari tahap tertinggi kembali ke tahap terendah.
hpSheet.addEventListener("click",e=>{
  if(!e.target.closest(".hgrabz")||Date.now()<hpNoClick)return;
  const ts=hpTs(),h=hpSheet.offsetHeight,nx=ts.find(x=>x>h+4);hpSheet.style.height=(nx||ts[0])+"px";
});

/* 2. geser tanggal mengikuti jari: dipanggil dari penangan geser di 09_aksi.js */
function hpNavMove(s,dx){s.nav.style.transition="none";s.nav.style.transform="translate3d("+dx+"px,0,0)";}
function hpNavEnd(s){
  const el=s.nav,cls=el.classList[0],n=+el.dataset.hswipeNav,w=el.offsetWidth||innerWidth,dir=s.dx<0?1:-1;
  const [t0,x0]=s.pts?.[0]||[0,s.x],v=s.pts?Math.abs((s.lx-x0)/Math.max(1,s.lt-t0)):0;
  if(Math.abs(s.dx)<60&&(v<.45||Math.abs(s.dx)<24)){hpAnim(el,[{transform:"translate3d("+s.dx+"px,0,0)"},{transform:"translate3d(0,0,0)"}],180).then(()=>{el.style.transform="";});return;}
  hpAnim(el,[{transform:"translate3d("+s.dx+"px,0,0)"},{transform:"translate3d("+(-dir*w)+"px,0,0)"}],150,"cubic-bezier(.4,0,1,1)").then(()=>{
    hpShift(dir,n);
    const nu=hpMain.querySelector("."+CSS.escape(cls)+"[data-hswipe-nav]");
    if(nu)hpAnim(nu,[{transform:"translate3d("+(dir*w*.6)+"px,0,0)",opacity:.3},{transform:"translate3d(0,0,0)",opacity:1}],240).then(()=>nu.getAnimations?.().forEach(a=>a.cancel()));
  });
}

/* 3. pindah layar: isi baru muncul halus (bukan berkedip) */
let hpScr="";
function hpScreenIn(){
  if(hs.s===hpScr)return;hpScr=hs.s;
  const sec=hpMain.firstElementChild;if(sec)hpAnim(sec,[{opacity:0,transform:"translate3d(0,6px,0)"},{opacity:1,transform:"translate3d(0,0,0)"}],200).then(()=>sec.getAnimations?.().forEach(a=>a.cancel()));
}

// ===== hp/12_tanya.js
// Tanya CEDC: lembar tanya jawab (HP: lembar dari bawah; web: panel kanan). (c) CEDC UNPRI. Rancangan 14 Des 2026.
// Hanya di aplikasi terpasang (API mandiri). Jawaban dari server (botTanya). Sejak 17 Des bot boleh menyusun kegiatan dan
// program: jawaban membawa {jenis, draf}, aplikasi membuka formulirnya yang sudah terisi; PIC sendiri menekan Terbitkan/Simpan.
// Percakapan hanya di memori halaman (hilang saat aplikasi ditutup); tidak disimpan di perangkat atau server.
const TNY_CONTOH=["Kegiatan semua unit minggu ini?","Program mana yang belum dilaporkan bulan ini?","Bantu saya membuat kegiatan baru","Bantu saya membuat program dan indikatornya"];
const TNY_FAKULTAS_RESMI=["FKKG","FIKES","FKK","FH","FEB","FBK","FP","FPsi","FAST"];
const TNY_FAK_MAP=new Map(TNY_FAKULTAS_RESMI.map(k=>[k.toLowerCase(),k]));
const TNY_JENIS_VALID=["acara","kunjungan","rapat","layanan","dokumen"];
let tny={m:[],sibuk:false,sisa:null},tnyTahanKirim=0;
J.tanya=sv('<path d="M11 3.5l1.9 5.1 5.1 1.9-5.1 1.9L11 17.5l-1.9-5.1L4 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>');
J.kirim=sv('<path d="M4 12l16-8-6 16-2.5-6.5z"/>');
const hpTanyaAda=()=>!!(live&&AWAL_APP.app&&!denied);
const hpTanyaBtn=()=>hpTanyaAda()?'<button type="button" class="htny" data-hact="tanya" aria-label="Tanya CEDC">'+J.tanya+'<span class="htny-tx">Tanya CEDC</span></button>':'';
function hpAiFormBar(mode,opts={}){
  if(!hpTanyaAda())return "";
  const suara=typeof tnySuaraBisa==="function"&&tnySuaraBisa();
  const can=opts.can!==false&&owned();
  if(mode==="lapor"){
    if(!can)return "";
    return '<div class="hp-ai-bar" data-hai-bar="lapor">'+
      '<button type="button" class="hp-ai-pill" data-hact="'+(suara?"ai-suara":"tanya")+'">'+(suara?J.mic:J.tanya)+'<span>Isi cepat dengan AI</span></button>'+
      '</div>';
  }
  if(mode==="lengkapi"){
    if(!can)return '<button type="button" class="hp-ai-pill sm" data-hact="tanya">'+J.tanya+'<span>Tanya AI</span></button>';
    return '<div class="hp-ai-inline" data-hai-bar="lengkapi">'+
      '<button type="button" class="hp-ai-pill sm" data-hact="'+(suara?"ai-suara":"tanya")+'">'+(suara?J.mic:J.tanya)+'<span>Bantu isi AI</span></button>'+
      '</div>';
  }
  if(mode==="detail"){
    return '<button type="button" class="hp-ai-pill xs" data-hai-bar="detail" data-hact="'+(suara?"ai-suara":"tanya")+'">'+(suara?J.mic:J.tanya)+'<span>Tanya AI</span></button>';
  }
  return "";
}
function tnyKonteksLabel(k){
  k=k||tnyKonteks();
  const judul=k.kegiatanJudul||k.programNama||"";
  if(!judul)return "";
  const extra=[k.unit,k.bulan?fMonth(k.bulan):""].filter(Boolean).join(" · ");
  return judul+(extra?" ("+extra+")":"");
}
const tnyCleanTeks=(s,max=120)=>String(s??"").replace(/[\u2013\u2014]/g,"-").replace(/[\r\n\t]+/g," ").replace(/\s{2,}/g," ").trim().slice(0,max);
function tnyLayarBawah(){
  const list=Array.isArray(hs?.st)?hs.st:[];
  for(let i=list.length-1;i>=0;i--){
    if(list[i]&&list[i].o&&list[i].o!=="tanya")return list[i];
  }
  return null;
}
// Konteks layar aman untuk Tanya CEDC: hanya metadata (tanpa peserta eksternal, kendala, tindak lanjut, catatan privat, atau tautan Drive).
function tnyKonteks(){
  const bawah=tnyLayarBawah();
  const layar=bawah?(bawah.o==="detail"?"det":tnyCleanTeks(bawah.o,24)):tnyCleanTeks(hs?.s||"hari",24);
  const rawMo=(bawah&&/^\d{4}-\d{2}$/.test(bawah.m||""))?bawah.m:(/^\d{4}-\d{2}$/.test(hs?.m||"")?hs.m:"");
  let unitAktif=tnyCleanTeks(unit||"",16);
  let programId="",programNama="",kegiatanRef="",kegiatanJudul="";
  if(bawah){
    if(bawah.o==="lapor"||bawah.o==="detail"){
      const a=typeof act==="function"?act(bawah.id):null;
      if(a){
        kegiatanRef=tnyCleanTeks(String(a.id||"").slice(0,8),12);
        kegiatanJudul=tnyCleanTeks(a.title||"",120);
        if(a.unit)unitAktif=tnyCleanTeks(a.unit,16);
        if(a.program){
          const p=typeof prg==="function"?prg(a.program):null;
          programId=tnyCleanTeks(a.program,64);
          if(p?.name)programNama=tnyCleanTeks(p.name,120);
        }
      }
    }else if(bawah.o==="lengkapi"){
      const p=typeof prg==="function"?prg(bawah.id):null;
      if(p){
        programId=tnyCleanTeks(p.id,64);
        programNama=tnyCleanTeks(p.name||"",120);
        if(p.unit)unitAktif=tnyCleanTeks(p.unit,16);
      }
    }else if(bawah.o==="program"){
      const editId=(typeof pdraft!=="undefined"&&pdraft?.editId)||bawah.editId||"";
      const p=editId&&typeof prg==="function"?prg(editId):null;
      if(p){
        programId=tnyCleanTeks(p.id,64);
        programNama=tnyCleanTeks(p.name||"",120);
      }else if(typeof pdraft!=="undefined"&&pdraft?.name){
        programNama=tnyCleanTeks(pdraft.name,120);
      }
    }else if(bawah.o==="ekspor"&&bawah.eksporUnit){
      const eu=String(bawah.eksporUnit).trim().toUpperCase();
      if(["CARU","IRU","IIU","LAU","TEU","QAU","ALL"].includes(eu))unitAktif=eu;
    }
  }
  return {layar,unit:unitAktif,bulan:rawMo,programId,programNama,kegiatanRef,kegiatanJudul};
}
function tnyContoh(){
  const layar=tnyKonteks().layar;
  if(layar==="lapor")return ["Bantu isi laporan kegiatan ini","Saran isian tambahan yang cocok","Fakultas sasaran mana yang relevan?","Apa saja indikator program ini?"];
  if(layar==="lengkapi")return ["Rekomendasi target bulan ini","Bantu isi laporan program bulan ini","Indikator mana yang masih kosong?","Apa arti indikator program ini?"];
  if(layar==="ekspor")return ["Apa saja isi laporan PDF dan Excel?","Rekomendasi target bulan ini","Program mana yang belum dilaporkan bulan ini?"];
  if(layar==="program")return ["Bantu saya membuat program dan indikatornya","Saran jenis kegiatan untuk program ini","Rekomendasi target bulan ini"];
  if(layar==="det")return ["Bantu isi laporan kegiatan ini","Saran isian tambahan yang cocok","Bantu ubah jadwal kegiatan ini"];
  if(layar==="laporan")return ["Program mana yang belum dilaporkan bulan ini?","Rekomendasi target bulan ini","Bantu saya membuat program dan indikatornya"];
  return TNY_CONTOH;
}
// Teks bot: di-escape dulu, lalu `kode`, **tebal**, butir "- ", dan baris baru. Tidak ada HTML dari model yang dipakai mentah.
function tnyFormat(t){
  const baris=esc(String(t||"")).replace(/`([^`\n]+)`/g,"<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g,"<b>$1</b>").split(/\n/);
  let h="",ul=false;
  baris.forEach(l=>{const m=l.match(/^\s*[-*•]\s+(.*)$/);
    if(m){if(!ul){h+="<ul>";ul=true;}h+="<li>"+m[1]+"</li>";return;}
    if(ul){h+="</ul>";ul=false;}h+=l.trim()?"<p>"+l+"</p>":"";});
  return h+(ul?"</ul>":"");
}
function tnyIsiHtml(){
  let h="";
  if(!tny.m.length)h+='<p class="htnb bot"><span>Halo. Tanyakan apa saja tentang portal CEDC, misalnya:</span></p><div class="htnc">'+tnyContoh().map(q=>'<button type="button" class="hchip" data-hact="tanya-contoh" data-q="'+esc(q)+'">'+esc(q)+'</button>').join("")+'</div>';
  h+=tny.m.map((x,i)=>x.r==="u"?'<div class="htnb me" data-mi="'+i+'"><span>'+esc(x.t)+'</span></div>':'<div class="htnb bot'+(x.e?" err":"")+(x.c?" cad":"")+'" data-mi="'+i+'"><span>'+tnyFormat(x.t)+(x.d?'<button type="button" class="hchip htnk" data-hact="tanya-draf" data-i="'+i+'">'+((globalThis.CEDC_BOT_KEGIATAN?.TOMBOL||{})[x.j]||"Buka formulir")+'</button>':'')+'</span></div>').join("");
  if(tny.sibuk)h+='<div class="htnb bot"><span class="htnd" aria-label="Menyiapkan jawaban"><i></i><i></i><i></i></span></div>';
  return h;
}
const tnyRiwayat=(maks=16)=>tny.m.filter(x=>!x.e&&x.t).slice(-maks).map(x=>({r:x.r,t:x.t}));
function hpTanya(){
  const k=tnyKonteks(),kLbl=tnyKonteksLabel(k);
  let b='<div class="htnh"><span class="ic">'+J.tanya+'</span><span><b>Tanya CEDC</b><small>'+(kLbl?"Asisten konteks halaman aktif":"Tanya, atau minta dibantu membuat kegiatan dan program")+'</small></span><button type="button" class="hib x" data-hclose aria-label="Tutup">'+J.x+'</button></div>';
  if(kLbl||tny.m.length){
    b+='<div class="htnctx" data-htn-ctx>'+(kLbl?'<span class="htnctx-t"><b>Sedang membantu:</b> '+esc(kLbl)+'</span>':'<span class="htnctx-t">Percakapan aktif</span>')+(tny.m.length?'<button type="button" class="htnctx-r" data-hact="tanya-reset">Obrolan baru</button>':"")+'</div>';
  }
  b+='<div class="htnl" aria-live="polite">'+tnyIsiHtml()+'</div>';
  const mic=typeof tnySuaraBisa==="function"&&tnySuaraBisa()?'<button type="button" class="hib htnm" data-hact="suara" aria-label="Tanya dengan suara" title="Tanya dengan suara (Gemini Live)"'+(tny.sibuk?" disabled":"")+'>'+J.mic+'</button>':'';
  const showChips=!sua&&tny.m.length>0&&["lapor","lengkapi","det","ekspor"].includes(k.layar);
  const chipBar=showChips?'<div class="htnc-bar" data-htn-quick>'+tnyContoh().map(q=>'<button type="button" class="hchip" data-hact="tanya-contoh" data-q="'+esc(q)+'"'+(tny.sibuk?" disabled":"")+'>'+esc(q)+'</button>').join("")+'</div>':"";
  const bar=sua&&!sua.ambient?'<div class="htnv" role="status"><span class="htnw'+(sua.st==="bicara"?" on":"")+'" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="tx">'+esc(TNY_STATUS[sua.st]||"")+'</span><button type="button" class="htnx" data-hact="suara-stop">Selesai</button></div>':'';
  const foot=bar||(chipBar+'<form class="htnf" id="hpTanyaF" autocomplete="off"><input id="hpTq" name="tq" class="hq" type="text" maxlength="500" placeholder="Tulis pertanyaan" aria-label="Pertanyaan untuk Tanya CEDC"'+(tny.sibuk?" disabled":"")+'>'+mic+'<button type="submit" class="hib htns" aria-label="Kirim"'+(tny.sibuk?" disabled":"")+'>'+J.kirim+'</button></form>'+
    '<p class="htnp">Jangan ketik data pribadi. Percakapan dapat dipakai Google untuk meningkatkan layanannya.'+(tny.sisa!==null?' Sisa hari ini: '+tny.sisa+' pertanyaan.':'')+(typeof tny.sisaSuara==="number"?' Sesi suara tersisa: '+tny.sisaSuara+'.':'')+'</p>');
  return {body:b,foot,after:()=>{
    const box=$(".hs-b",hpSheet);if(box&&hpTop()?.o==="tanya")box.scrollTop=box.scrollHeight;
    const f=$("#hpTanyaF");if(f&&!f.dataset.on){f.dataset.on="1";f.addEventListener("submit",e=>{e.preventDefault();hpTanyaKirim($("#hpTq")?.value);});}
    const i=$("#hpTq");if(i&&!tny.sibuk&&hpW())i.focus();
    if(!sua&&!tny.sibuk&&typeof tnyPraMulai==="function")tnyPraMulai();
  }};
}
function hpTanyaGambar(sebagian){
  if(hpTop()?.o!=="tanya")return;
  if(sebagian){
    const list=$(".htnl",hpSheet),bar=$(".htnv",hpSheet);
    if(list&&!!sua===!!bar){
      list.innerHTML=tnyIsiHtml();
      if(bar&&sua){
        const tx=$(".tx",bar),w=$(".htnw",bar);
        if(tx)tx.textContent=TNY_STATUS[sua.st]||"";
        if(w)w.classList.toggle("on",sua.st==="bicara");
      }
      const box=$(".hs-b",hpSheet);if(box)box.scrollTop=box.scrollHeight;
      return;
    }
  }
  hpOverlay();
}
async function hpTanyaKirim(q){
  q=String(q||"").trim();if(!q||tny.sibuk)return;
  const riwayat=tnyRiwayat(16),konteks=tnyKonteks();
  const i=$("#hpTq");if(i)i.value="";
  if(sua)return;if(typeof tnyPraBatal==="function")tnyPraBatal();tny.m.push({r:"u",t:q});tny.sibuk=true;hpTanyaGambar();
  let buka=null;
  try{const r=await CEDCPilot.bridge(google,"botTanya",{q,riwayat,konteks});const x={r:"b",t:String(r?.jawab||"Tidak ada jawaban."),c:!!r?.cadangan};
    if(r?.draf&&(globalThis.CEDC_BOT_KEGIATAN?.JENIS||[]).includes(r.jenis)){x.d=tnyLengkapiKonteksDraf(r.jenis,r.draf,konteks);x.j=r.jenis;buka=x;}
    tny.m.push(x);if(typeof r?.sisa==="number")tny.sisa=r.sisa;}
  catch(e){tny.m.push({r:"b",t:String(e?.message||e||"Tanya CEDC gagal tersambung.").slice(0,300),e:true});}
  finally{tny.sibuk=false;hpTanyaGambar();}
  if(buka&&hpTop()?.o==="tanya")tnyTerapkanAtauBuka(buka.j,buka.d,{tutupTanya:true});
}
// Buka formulir yang disiapkan bot, di atas panel Tanya (Tutup kembali ke percakapan). Program dicocokkan dengan kode atau
// nama program unit ini; yang tidak dikenal dibiarkan kosong (PIC memilih sendiri).
function tnyCariProgram(q){q=String(q||"").trim();if(!q)return null;const f=s=>String(s||"").toLowerCase().replace(/\s+/g," ").trim();
  return programs().find(p=>p.id.toUpperCase()===q.toUpperCase())||programs().find(p=>f(p.name)===f(q))||null;}
function tnyLengkapiKonteksDraf(jenis,d,k){
  if(!d||typeof d!=="object")return d;
  k=k||(typeof tnyKonteks==="function"?tnyKonteks():{});
  const out={...d};
  if(jenis==="lapor")out.statusEksplisit=!!d.statusEksplisit;
  if(["lapor","ubah","batal"].includes(jenis)&&!String(out.ref||"").trim()&&k.kegiatanRef){
    out.ref=String(k.kegiatanRef).slice(0,12);
  }
  if(jenis==="laporan"&&!String(out.program||"").trim()&&k.programId){
    out.program=String(k.programId);
  }
  return out;
}
function tnyNormPeserta(d){
  if(!d||typeof d!=="object")return [];
  const sources=[d.peserta,d.mitra,d.pesertaEksternal,d.peserta_eksternal,d.daftarPeserta,d.daftar_peserta];
  let raw=[];
  for(const src of sources){
    if(Array.isArray(src)&&src.length){raw=src;break;}
    if(src&&typeof src==="object"&&!Array.isArray(src)){raw=[src];break;}
  }
  return raw.map(r=>{
    if(!r||typeof r!=="object")return null;
    const nama=tnyCleanTeks(r.nama??r.name??r.full_name??r.fullName??r.namaLengkap??r.nama_lengkap??"",120);
    const instansi=tnyCleanTeks(r.instansi??r.org??r.perusahaan??r.mitra??r.institusi??r.institution??r.organization??r.company??r.lembaga??"",150);
    const jabatan=tnyCleanTeks(r.jabatan??r.role??r.posisi??r.position??r.role_title??r.roleTitle??"",100);
    if(!nama&&!instansi)return null;
    return {id:"",nama,instansi,jabatan};
  }).filter(Boolean);
}
function tnyLaporkanGalat(msg,dariAmbient){
  if(!msg)return;
  if(!dariAmbient&&hpTop()?.o==="tanya"){tny.m.push({r:"b",t:msg,e:true});hpTanyaGambar();return;}
  if(typeof snack==="function")snack(msg);
}
function tnyBukaFormulirBaru(jenis,d,dariSuara,c){
  if(TNY_LANJUT[jenis]){TNY_LANJUT[jenis](d,c);return {ok:true,opened:true};}
  if(jenis==="program"){
    const KJ=globalThis.CEDC_KEGIATAN_JENIS,rawAt=String(d.activityType||"").trim().toLowerCase();
    const at=KJ?.adalahJenis?.(rawAt)?rawAt:(TNY_JENIS_VALID.includes(rawAt)?rawAt:"");
    pdraft={editId:"",name:d.name||"",goal:d.goal||"",activityType:at,pinnedFields:[],inds:(d.inds||[]).map(x=>{const me=x.measure||"",std=typeof hpSatMatch==="function"?hpSatMatch(me):"";return {name:x.name||"",measure:me,method:HPMETHOD[x.method]?x.method:"MANUAL",definition:x.definition||"",customSatuan:!!(me&&!std),lastStd:std||""};}),
      open:-1,hint:d.name||"",jadwal:{mode:d.jadwal?.mode||"activity",bulan:d.jadwal?.bulan||[]}};
    hpOpen("program",{from:"tanya"},true);return {ok:true,opened:true};
  }
  hpNewDraft({day:d.day,start:d.start,end:d.end});
  const p=tnyCariProgram(d.program);
  // Tanggal dari bot dipakai apa adanya, termasuk tanggal yang sudah lewat (mencatat kegiatan yang sudah terjadi).
  Object.assign(hdraft,{day:d.day||hdraft.day,title:d.title||"",location:d.location||"",notes:d.notes||"",wantMeet:!!d.wantMeet,
    guests:(d.guests||[]).filter(u=>tamuDari(unit).includes(u)),lapor:!!(p||d.program),program:p?p.id:""});
  if(d.program&&!p){tny.m.push({r:"b",t:"Program \""+String(d.program).slice(0,110)+"\" belum ada di unit "+unit+". Pilih programnya di formulir (tombol **Program**), atau buat program baru dari sana."});}
  hpOpen("buat",null,true);
  return {ok:true,opened:true};
}
function tnyBukaDraf(jenis,d,dariSuara){
  return tnyTerapkanAtauBuka(jenis,d,{dariSuara:!!dariSuara});
}
// Web: tombol "Tanya CEDC" di bilah atas menggantikan ikon Bantuan (Bantuan singkat tetap ada di laci dan lembar akun).
function hpTanyaBar(){if(typeof sua!=="undefined"&&sua&&!sua.ambient&&hpTop()?.o!=="tanya")hpSuaraStop("");const a=hpTanyaAda(),t=$("#tanyaBtn"),h=$("#helpBtn");if(t)t.hidden=!a;if(h)h.hidden=a;}
$("#tanyaBtn")?.addEventListener("click",()=>{if(!hpMode)return;const cur=hpTop(),keep=["lengkapi","lapor","detail"].includes(cur?.o);if(cur?.o==="lapor"&&$("#hpLap")&&typeof hpLaporSync==="function"){hpLaporSync(cur);hpReplace();}hpNest=keep;hpOpen("tanya",null,keep);});

// 18 Des: kegiatan yang sudah ada (ubah, batal, lapor) dan laporan program bulanan. Bot merujuk kegiatan dengan ref (8 karakter
// awal ID). tnyPeriksa dipakai juga oleh Tanya suara SEBELUM menjawab Google, agar bot tidak mengaku formulir terbuka padahal gagal.
function tnyCariKegiatan(ref){ref=String(ref||"").toLowerCase();return ref.length>=4?db.activities.find(a=>String(a.id).toLowerCase().startsWith(ref))||null:null;}
function tnyBolehUnit(u){return u===unit||[...unitSel.options].some(o=>o.value===u);}
function tnyPindahUnit(u){if(u&&u!==unit){unitSel.value=u;unit=u;active="";hpRender();}}
const tnyCocok=(xs,q)=>{const f=s=>String(s||"").toLowerCase().replace(/\s+/g," ").trim(),k=f(q);return xs.find(i=>f(i.id)===k)||xs.find(i=>f(i.name)===k)||xs.find(i=>f(i.name).includes(k)||k.includes(f(i.name)))||null;};
function tnyPeriksa(jenis,d){
  if(!owned())return {galat:"Akun ini hanya bisa melihat; mengubah kegiatan atau laporan hanya untuk PIC unit."};
  if(jenis==="laporan"){
    const q=String(d.program||"").trim(),p=tnyCariProgram(q)||db.programs.find(x=>x.id.toUpperCase()===q.toUpperCase()&&x.status!=="archived")||tnyCocok(db.programs.filter(x=>tnyBolehUnit(x.unit)),q);
    if(!p)return {galat:"Program \""+q.slice(0,110)+"\" tidak ditemukan. Sebutkan kode programnya, misalnya "+(programs()[0]?.id||"CARU-P01")+"."};
    if(!tnyBolehUnit(p.unit))return {galat:"Program "+p.id+" milik unit "+p.unit+"; akun ini tidak bisa mengisi laporannya."};
    return {p,unit:p.unit};
  }
  const a=tnyCariKegiatan(d.ref);
  if(!a)return {galat:"Kegiatan dengan kode "+String(d.ref||"").slice(0,12)+" tidak ditemukan. Sebutkan judul dan tanggalnya agar bisa dicari lagi."};
  if(!tnyBolehUnit(a.unit))return {galat:"Kegiatan \""+a.title+"\" milik unit "+a.unit+"; akun ini tidak bisa mengubahnya."};
  if(a.status==="cancelled")return {galat:"Kegiatan \""+a.title+"\" sudah dibatalkan."};
  if((jenis==="ubah"||jenis==="batal")&&(a.status!=="scheduled"||a.kind==="draft"||!a.published))return {galat:"Kegiatan \""+a.title+"\" "+(a.status==="done"?"sudah terlaksana":"belum terbit")+", jadi tidak bisa "+(jenis==="ubah"?"diubah":"dibatalkan")+" dari sini."};
  if(jenis==="lapor"&&(a.kind!=="report"||!a.program))return {galat:"Kegiatan \""+a.title+"\" masih Agenda saja (tidak masuk laporan program). Hubungkan dulu ke program di detail kegiatan, lalu lapor hasilnya."};
  return {a,unit:a.unit};
}
const TNY_LANJUT={
  ubah:(d,{a})=>hpBukaUbah(a,d),
  batal:(d,{a})=>hpOpen("detail",{id:a.id,cancel:true},true),
  lapor:(d,{a})=>{
    const p=prg(a.program),sums=(p?.indicators||[]).filter(i=>i.method==="SUM"),vals={},lewat=[];
    if(a.results&&typeof a.results==="object"){
      Object.entries(a.results).forEach(([k,v])=>{if(v!==null&&v!==undefined&&v!=="")vals[k]=String(v);});
    }
    (d.hasil||[]).forEach(h=>{const i=tnyCocok(sums,h.indikator);if(i)vals[i.id]=String(h.nilai);else lewat.push(h.indikator);});
    if(lewat.length)tny.m.push({r:"b",t:"Indikator "+lewat.join(", ")+" tidak ada di program "+(p?.name||"")+" (atau bukan angka hasil kegiatan), jadi tidak diisi."});
    const rawFak=Array.isArray(d.fakultas)?d.fakultas:(typeof d.fakultas==="string"?d.fakultas.split(/[,;]+/):[]);
    const fakultas=[...new Set(rawFak.map(k=>TNY_FAK_MAP.get(String(k||"").trim().toLowerCase())).filter(Boolean))];
    const extras={},ditolak=[];
    const rawExtras=Array.isArray(d.extras)?d.extras:(d.extras&&typeof d.extras==="object"?Object.entries(d.extras).map(([field_id,nilai])=>({field_id,nilai})):[]);
    const catatTolak=fid=>{const s=tnyCleanTeks(fid,64);if(s&&!ditolak.includes(s))ditolak.push(s);};
    rawExtras.forEach(item=>{
      if(!item||typeof item!=="object")return;
      const fid=String(item.field_id||item.id||"").trim();
      const rawVal=item.nilai!==undefined?item.nilai:item.value;
      if(!fid)return;
      const def=typeof pustakaById==="function"?pustakaById(fid):(Array.isArray(db?.pustaka)?db.pustaka.find(x=>x.field_id===fid):null);
      if(!def||def.status!=="active"||def.is_private){catatTolak(fid);return;}
      if(rawVal===null||rawVal===undefined||String(rawVal).trim()==="")return;
      if(def.field_type==="number"){
        const n=Number(String(rawVal).replace(",","."));
        if(!Number.isFinite(n)||n<0)return;
        extras[def.field_id]=n;
      }else{
        extras[def.field_id]=String(rawVal).replace(/[\u2013\u2014]/g,"-").trim().slice(0,500);
      }
    });
    (Array.isArray(d.extrasDitolak)?d.extrasDitolak:[]).forEach(fid=>catatTolak(fid));
    const catatanParts=[];
    if(ditolak.length){
      const msgTolak="Isian "+ditolak.join(", ")+" tidak dikenal atau bersifat privat sehingga diabaikan. Anda dapat mengusulkannya lewat fitur Usulkan isian baru.";
      catatanParts.push(msgTolak);
      tny.m.push({r:"b",t:msgTolak});
    }
    const pesList=tnyNormPeserta(d);
    const stValid=["done","cancelled","scheduled"];
    const nextSt=stValid.includes(d.status)?d.status:"done";
    const statusAwal=(d.statusEksplisit===true||!a.status||a.status==="scheduled")?nextSt:a.status;
    const statusChanged=d.statusEksplisit===true||!a.status||a.status==="scheduled";
    const laporState={id:a.id,status:statusAwal,actual:d.actual||a.actual||"",vals,botDariAi:true};
    const rec={status:statusChanged,vals:Object.keys(vals),fakultas:[],extras:[],peserta:false,kendala:false,tindakLanjut:false};
    if(fakultas.length){laporState.fakultas=fakultas;rec.fakultas=fakultas;}
    if(Object.keys(extras).length){laporState.extras=extras;rec.extras=Object.keys(extras);}
    if(pesList.length){
      const basePes=Array.isArray(a.peserta)?a.peserta.map(x=>({id:x.id||"",nama:x.nama||"",instansi:x.instansi||"",jabatan:x.jabatan||""})).filter(r=>String(r.nama||"").trim()||String(r.instansi||"").trim()||String(r.jabatan||"").trim()):[];
      const idxByKey=new Map();
      basePes.forEach((r,idx)=>{idxByKey.set((String(r.nama||"").trim()+"|"+String(r.instansi||"").trim()).toLowerCase(),idx);});
      pesList.forEach(r=>{
        const key=(r.nama+"|"+r.instansi).toLowerCase();
        if(idxByKey.has(key)){
          const prev=basePes[idxByKey.get(key)];
          if(prev&&!String(prev.jabatan||"").trim()&&r.jabatan)prev.jabatan=r.jabatan;
        }else{
          idxByKey.set(key,basePes.length);
          basePes.push(r);
        }
      });
      laporState.peserta=basePes;
      laporState.adaEksternal=true;
      rec.peserta=true;
    }else if(d.adaEksternal===true||d.ada_eksternal===true){
      laporState.adaEksternal=true;
      laporState.botAdaEksternal=true;
    }
    const tlVal=d.tindakLanjut!==undefined?d.tindakLanjut:d.tindak_lanjut;
    if(d.kendala){laporState.kendala=String(d.kendala).replace(/[\u2013\u2014]/g,"-").trim().slice(0,1000);rec.kendala=true;}
    if(tlVal){laporState.tindakLanjut=String(tlVal).replace(/[\u2013\u2014]/g,"-").trim().slice(0,1000);rec.tindakLanjut=true;}
    laporState.aiRec=rec;
    laporState.aiBanner="Rekomendasi AI diterapkan ke formulir. Periksa kembali lalu tekan Simpan hasil.";
    if(catatanParts.length)laporState.botCatatan=catatanParts.join(" ");
    hpOpen("lapor",laporState,true);
  },
  laporan:(d,{p})=>{
    const mo=/^\d{4}-\d{2}$/.test(d.bulan||"")?d.bulan:hs.m;
    hpOpen("lengkapi",{id:p.id,m:mo},true);
    tnyIsiLengkapiDom(p,d);
  }
};
function tnyIsiLengkapiDom(p,d){
  const f=$("#hpRep"),CI=globalThis.CEDC_INDIKATOR;if(!f)return {ok:false,count:0};
  const lewat=[];let count=0;
  const isi=(n,v)=>{const el=f.querySelector('[name="'+CSS.escape(n)+'"]');if(!el||el.readOnly||v===null||v===undefined||v==="")return false;el.value=String(v);count++;return true;};
  const tandai=indId=>{
    const card=f.querySelector('.hic[data-hind="'+CSS.escape(indId)+'"]');
    if(!card)return;
    card.classList.add("hp-ai-rec");
    const ht=$(".ht",card);
    if(ht&&!$(".hp-ai-tag",ht))ht.insertAdjacentHTML("beforeend",' <span class="hp-ai-tag">Rekomendasi AI</span>');
  };
  (d.nilai||[]).forEach(x=>{
    const i=tnyCocok(p.indicators,x.indikator);
    if(!i){lewat.push(x.indikator);return;}
    let hit=false;
    if(isi("target-"+i.id,x.target))hit=true;
    if(i.method==="MANUAL"&&!CI?.otomatisUnik?.(i.id)&&isi("actual-"+i.id,x.realisasi))hit=true;
    if(i.method==="STAGE"&&isi("stage-"+i.id,x.tahap))hit=true;
    if(hit)tandai(i.id);
  });
  if(d.catatan&&isi("notes",d.catatan))count++;
  hpRepSync(f);
  const ban=$("#hpRepAiBanner");
  if(ban&&count>0){
    const msg="Rekomendasi AI diterapkan langsung ke "+count+" kolom. Periksa kembali lalu tekan Simpan laporan.";
    const top=hpTop();if(top?.o==="lengkapi")top.aiBanner=msg;
    ban.innerHTML=J.tanya+"<span>"+esc(msg)+"</span>";
    ban.hidden=false;
    ban.scrollIntoView({block:"nearest",behavior:"smooth"});
  }
  if(lewat.length&&!sua?.ambient)tny.m.push({r:"b",t:"Indikator "+lewat.join(", ")+" tidak ada di program "+p.name+", jadi tidak diisi."});
  return {ok:count>0,count};
}
function tnyTerapkanKeLapor(layer,a,p,dUse,opts={}){
  if(!layer||!a||!p)return {ok:false};
  if($("#hpLap")?.dataset?.id===layer.id&&typeof hpLaporSync==="function")hpLaporSync(layer);
  const stValid=["done","cancelled","scheduled"];
  const nextStatus=stValid.includes(dUse.status)?dUse.status:"done";
  let statusChanged=false;
  if(dUse.statusEksplisit===true||!layer.status||layer.status==="scheduled"){
    if(layer.status!==nextStatus||dUse.statusEksplisit===true)statusChanged=true;
    layer.status=nextStatus;
  }
  if(dUse.actual)layer.actual=dUse.actual;
  if(!layer.vals||typeof layer.vals!=="object")layer.vals={};
  const sums=(p.indicators||[]).filter(i=>i.method==="SUM");
  const recVals=[],lewat=[];
  (dUse.hasil||[]).forEach(h=>{
    const i=tnyCocok(sums,h.indikator);
    if(i){layer.vals[i.id]=String(h.nilai);recVals.push(i.id);}
    else lewat.push(h.indikator);
  });
  const rawFak=Array.isArray(dUse.fakultas)?dUse.fakultas:(typeof dUse.fakultas==="string"?dUse.fakultas.split(/[,;]+/):[]);
  const newFak=[...new Set(rawFak.map(k=>TNY_FAK_MAP.get(String(k||"").trim().toLowerCase())).filter(Boolean))];
  if(newFak.length)layer.fakultas=[...new Set([...(Array.isArray(layer.fakultas)?layer.fakultas:[]),...newFak])];
  if(!layer.extras||typeof layer.extras!=="object")layer.extras={};
  if(!Array.isArray(layer.extraOrder))layer.extraOrder=[];
  const rawExtras=Array.isArray(dUse.extras)?dUse.extras:(dUse.extras&&typeof dUse.extras==="object"?Object.entries(dUse.extras).map(([field_id,nilai])=>({field_id,nilai})):[]);
  const recExt=[],ditolak=[];
  const catatTolak=fid=>{const s=tnyCleanTeks(fid,64);if(s&&!ditolak.includes(s))ditolak.push(s);};
  rawExtras.forEach(item=>{
    if(!item||typeof item!=="object")return;
    const fid=String(item.field_id||item.id||"").trim();
    const rawVal=item.nilai!==undefined?item.nilai:item.value;
    if(!fid)return;
    const def=typeof pustakaById==="function"?pustakaById(fid):(Array.isArray(db?.pustaka)?db.pustaka.find(x=>x.field_id===fid):null);
    if(!def||def.status!=="active"||def.is_private){catatTolak(fid);return;}
    if(rawVal===null||rawVal===undefined||String(rawVal).trim()==="")return;
    if(def.field_type==="number"){
      const n=Number(String(rawVal).replace(",","."));
      if(!Number.isFinite(n)||n<0)return;
      layer.extras[def.field_id]=n;
    }else{
      layer.extras[def.field_id]=String(rawVal).replace(/[\u2013\u2014]/g,"-").trim().slice(0,500);
    }
    if(!layer.extraOrder.includes(def.field_id))layer.extraOrder.push(def.field_id);
    recExt.push(def.field_id);
  });
  (Array.isArray(dUse.extrasDitolak)?dUse.extrasDitolak:[]).forEach(fid=>catatTolak(fid));
  const pesList=tnyNormPeserta(dUse);
  if(pesList.length){
    layer.adaEksternal=true;
    const curPes=(Array.isArray(layer.peserta)?layer.peserta:[]).filter(r=>String(r.nama||"").trim()||String(r.instansi||"").trim()||String(r.jabatan||"").trim());
    const idxByKey=new Map();
    curPes.forEach((r,idx)=>{
      const key=(String(r.nama||"").trim()+"|"+String(r.instansi||"").trim()).toLowerCase();
      if(!idxByKey.has(key))idxByKey.set(key,idx);
    });
    pesList.forEach(r=>{
      const key=(r.nama+"|"+r.instansi).toLowerCase();
      if(idxByKey.has(key)){
        const prev=curPes[idxByKey.get(key)];
        if(prev&&!String(prev.jabatan||"").trim()&&r.jabatan)prev.jabatan=r.jabatan;
      }else{
        idxByKey.set(key,curPes.length);
        curPes.push({id:"",nama:r.nama,instansi:r.instansi,jabatan:r.jabatan});
      }
    });
    layer.peserta=curPes;
  }else if(dUse.adaEksternal===true||dUse.ada_eksternal===true){
    layer.adaEksternal=true;layer.botAdaEksternal=true;
  }
  const tlVal=dUse.tindakLanjut!==undefined?dUse.tindakLanjut:dUse.tindak_lanjut;
  const hasKen=!!(dUse.kendala&&String(dUse.kendala).trim());
  const hasTl=!!(tlVal&&String(tlVal).trim());
  if(hasKen)layer.kendala=String(dUse.kendala).replace(/[\u2013\u2014]/g,"-").trim().slice(0,1000);
  if(hasTl)layer.tindakLanjut=String(tlVal).replace(/[\u2013\u2014]/g,"-").trim().slice(0,1000);
  layer.botDariAi=true;
  const prevRec=layer.aiRec&&typeof layer.aiRec==="object"?layer.aiRec:{vals:[],fakultas:[],extras:[]};
  layer.aiRec={
    status:!!(prevRec.status||statusChanged),
    vals:[...new Set([...(prevRec.vals||[]),...recVals])],
    fakultas:[...new Set([...(prevRec.fakultas||[]),...newFak])],
    extras:[...new Set([...(prevRec.extras||[]),...recExt])],
    peserta:!!(prevRec.peserta||pesList.length),
    kendala:!!(prevRec.kendala||hasKen),
    tindakLanjut:!!(prevRec.tindakLanjut||hasTl)
  };
  layer.aiBanner="Rekomendasi AI diterapkan langsung ke formulir. Periksa kembali lalu tekan Simpan hasil.";
  if(ditolak.length){
    const msgTolak="Isian "+ditolak.join(", ")+" tidak dikenal atau bersifat privat sehingga diabaikan. Anda dapat mengusulkannya lewat fitur Usulkan isian baru.";
    layer.botCatatan=msgTolak;
    if(!opts.dariAmbient)tny.m.push({r:"b",t:msgTolak});
  }
  if(lewat.length&&!opts.dariAmbient){
    tny.m.push({r:"b",t:"Indikator "+lewat.join(", ")+" tidak ada di program "+(p?.name||"")+" (atau bukan angka hasil kegiatan), jadi tidak diisi."});
  }
  layer._aiForce=true;
  return {ok:true,merged:true,count:(statusChanged?1:0)+recVals.length+newFak.length+recExt.length+pesList.length+(hasKen?1:0)+(hasTl?1:0)};
}
function tnySalinSnapshotLapor(snap,cur){
  if(!snap||!cur||!snap._laporInit)return;
  cur._laporInit=true;
  if(snap.status)cur.status=snap.status;
  if(snap.actual!==undefined)cur.actual=snap.actual;
  if(snap.vals)cur.vals={...snap.vals};
  if(Array.isArray(snap.fakultas))cur.fakultas=[...snap.fakultas];
  if(snap.extras)cur.extras={...snap.extras};
  if(Array.isArray(snap.extraOrder))cur.extraOrder=[...snap.extraOrder];
  if(snap.adaEksternal!==undefined)cur.adaEksternal=snap.adaEksternal;
  if(Array.isArray(snap.peserta))cur.peserta=snap.peserta.map(x=>({...x}));
  if(snap.kendala!==undefined)cur.kendala=snap.kendala;
  if(snap.tindakLanjut!==undefined)cur.tindakLanjut=snap.tindakLanjut;
  if(snap.aiRec)cur.aiRec={...snap.aiRec};
  if(snap.botCatatan)cur.botCatatan=snap.botCatatan;
}
// Satu pintu penggabungan / pembukaan formulir AI untuk suara melayang (ambient), suara chat, dan tanya ketik.
function tnyTerapkanAtauBuka(jenis,d,opts={}){
  if(!d)return {ok:false};
  // Cegah klik hantu (phantom click) agar tombol Terbitkan/Simpan/Ya, batalkan tidak tertekan sendiri.
  tnyTahanKirim=Math.max(tnyTahanKirim,Date.now()+(opts.dariSuara?900:450));
  if(!owned()){
    const msg="Hanya PIC unit yang bisa membuat atau mengubah kegiatan dan program. Akun ini hanya bisa melihat.";
    tnyLaporkanGalat(msg,opts.dariAmbient);
    return {ok:false,galat:msg};
  }
  const dUse=tnyLengkapiKonteksDraf(jenis,d);
  let c=null;
  if(TNY_LANJUT[jenis]){
    c=tnyPeriksa(jenis,dUse);
    if(c.galat){tnyLaporkanGalat(c.galat,opts.dariAmbient);return {ok:false,galat:c.galat};}
    tnyPindahUnit(c.unit);
  }
  const top=hpTop(),inTanya=top?.o==="tanya",cand=inTanya?tnyLayarBawah():top;
  if(jenis==="lapor"&&cand&&cand.o==="lapor"&&cand.id===c.a.id){
    const a=act(cand.id),p=a?prg(a.program):null;
    if(!a||!p)return {ok:false};
    if(inTanya&&opts.tutupTanya!==false){
      const snap={...cand,vals:cand.vals?{...cand.vals}:undefined,fakultas:Array.isArray(cand.fakultas)?[...cand.fakultas]:undefined,extras:cand.extras?{...cand.extras}:undefined,extraOrder:Array.isArray(cand.extraOrder)?[...cand.extraOrder]:undefined,peserta:Array.isArray(cand.peserta)?cand.peserta.map(x=>({...x})):undefined,aiRec:cand.aiRec?{...cand.aiRec}:undefined};
      hpBack(1,()=>{
        const cur=hpTop();
        if(cur&&cur.o==="lapor"&&cur.id===c.a.id){
          tnySalinSnapshotLapor(snap,cur);
          tnyTerapkanKeLapor(cur,a,p,dUse,opts);
          hpReplace();
          hpOverlay();
          if(typeof snack==="function")snack("Rekomendasi AI diterapkan ke formulir.");
        }
      });
      return {ok:true,merged:true};
    }
    const res=tnyTerapkanKeLapor(cand,a,p,dUse,opts);
    if(res.ok&&!inTanya){hpReplace();hpOverlay();}
    return res;
  }
  if(jenis==="laporan"&&cand&&cand.o==="lengkapi"&&cand.id===c.p.id&&(!dUse.bulan||dUse.bulan===(cand.m||hs.m))){
    if(inTanya&&opts.tutupTanya!==false){
      hpBack(1,()=>{
        const cur=hpTop();
        if(cur&&cur.o==="lengkapi"&&cur.id===c.p.id){
          tnyIsiLengkapiDom(c.p,dUse);
          hpReplace();
        }
      });
      return {ok:true,merged:true};
    }
    return tnyIsiLengkapiDom(c.p,dUse);
  }
  if(opts.dariAmbient&&jenis==="lapor"&&top?.o==="detail"&&TNY_LANJUT.lapor){
    if(typeof sua!=="undefined"&&sua)sua.targetLayar="lapor";
    if(hs.st.length>=2&&hs.st[hs.st.length-2]?.o==="lengkapi"){
      hs={...hs,st:hs.st.slice(0,-1)};hpReplace();
    }
    TNY_LANJUT.lapor(dUse,c);
    return {ok:true,opened:true};
  }
  if(opts.hanyaJikaCocok)return {ok:false};
  return tnyBukaFormulirBaru(jenis,dUse,!!opts.dariSuara,c);
}
// Mode suara melayang (ambient): delegasi ke satu pintu tnyTerapkanAtauBuka demi kompatibilitas.
function tnyTerapkanLangsung(jenis,d){
  return tnyTerapkanAtauBuka(jenis,d,{dariSuara:true,dariAmbient:true,tutupTanya:false,hanyaJikaCocok:true});
}
// 19 Des: setelah PIC menyimpan sesuatu, percakapan Tanya CEDC mencatatnya (dengan kode ref) agar bot ingat pada giliran berikutnya.
function tnyCatat(t){if(typeof tnyPraBatal==="function")tnyPraBatal();if(typeof tny!=="undefined"&&tny.m.length){tny.m.push({r:"b",t});hpTanyaGambar();}}
function tnyCatatKegiatan(a,apa){if(a)tnyCatat("Tercatat: kegiatan \""+a.title+"\" "+apa+" ("+a.day+" pukul "+a.start+"-"+a.end+", kode "+String(a.id).slice(0,8)+").");}

// ===== hp/12b_suara.js
// Tanya CEDC suara (Gemini 4 Live). (c) CEDC UNPRI. Tahap 3 rancangan 14 Des 2026, dibangun 16 Des.
// Alur: ketukan tombol mikrofon -> izin mikrofon + AudioContext (harus di dalam ketukan, syarat iOS) -> server memberi
// token sekali pakai + setup (botSuara) -> WebSocket langsung ke Google -> suara 16 kHz naik, suara bot 24 kHz turun,
// transkrip dua arah tampil di panel. Sesi berhenti sendiri setelah batas menit dari server, saat panel ditutup, atau Selesai.
const TNY_WS="wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained";
const TNY_WORKLET="assets/app/suara-worklet.js";
let sua=null,tnyPra=null;
// Lambang Gemini Live: 3 batang gelombang suara + bintang kilau 4 sudut di kanan atas
J.mic=sv('<path d="M4.5 11.5v4M8.5 8.5v10M12.5 10.5v6"/><path d="M18 3.5Q18 7.5 22 7.5Q18 7.5 18 11.5Q18 7.5 14 7.5Q18 7.5 18 3.5Z" fill="currentColor" stroke="none"/>');
const tnySuaraBisa=()=>!!(navigator.mediaDevices?.getUserMedia&&window.AudioWorkletNode&&window.WebSocket);
// Pra-muat token suara diam-diam saat panel Tanya dibuka agar ketukan tombol suara langsung tersambung cepat.
const tnyPraKunci=()=>{const k=typeof tnyKonteks==="function"?tnyKonteks():{unit};return [k.unit||unit,k.layar||"",k.bulan||"",k.programId||"",k.kegiatanRef||"",tny.m.length,tny.m[tny.m.length-1]?.t?.slice(0,40)||""].join("|");};
function tnyPraBatal(){tnyPra=null;}
function tnyPraMulai(){
  if(!live||!AWAL_APP.app||denied||sua||!tnySuaraBisa())return;
  const k=tnyPraKunci();
  if(tnyPra&&tnyPra.k===k&&Date.now()-tnyPra.t<42000)return;
  const konteks=typeof tnyKonteks==="function"?tnyKonteks():undefined;
  tnyPra={k,t:Date.now(),p:CEDCPilot.bridge(google,"botSuara",{pra:true,riwayat:tnyRiwayat(10),konteks}).catch(()=>null)};
}
// PCM: Float32 [-1,1] <-> Int16 little-endian base64
function tnyKeB64(f){const b=new ArrayBuffer(f.length*2),v=new DataView(b);for(let i=0;i<f.length;i++){const s=Math.max(-1,Math.min(1,f[i]));v.setInt16(i*2,s<0?s*0x8000:s*0x7fff,true);}let t="";const u=new Uint8Array(b);for(let i=0;i<u.length;i+=0x8000)t+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(t);}
function tnyDariB64(s){const t=atob(s),n=t.length>>1,f=new Float32Array(n);for(let i=0;i<n;i++){let x=t.charCodeAt(2*i)|(t.charCodeAt(2*i+1)<<8);if(x>=0x8000)x-=0x10000;f[i]=x/0x8000;}return f;}
let tnyRT=0;const tnyGambarNanti=()=>{if(tnyRT)return;tnyRT=setTimeout(()=>{tnyRT=0;hpTanyaGambar(true);},120);};
function tnyStatusSync(){
  if(!sua)return;
  if(sua.ambient){hpAmbRender();return;}
  if(hpTop()?.o!=="tanya")return;
  const bar=$(".htnv",hpSheet);if(!bar)return;
  const tx=$(".tx",bar),w=$(".htnw",bar);
  if(tx)tx.textContent=TNY_STATUS[sua.st]||"";
  if(w)w.classList.toggle("on",sua.st==="bicara");
}
// Mode suara melayang (ambient): pop-up orb suara di bagian bawah layar tanpa jendela chat & tanpa transkrip teks.
const TNY_AMB_STATUS={izin:"Meminta izin mikrofon...",token:"Menyiapkan suara...",sambung:"Menyambung...",dengar:"Silakan bicara...",bicara:"Tanya CEDC menjawab...",diterapkan:"Terisi · lanjut bicara"};
const TNY_KBD_SVG='<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 15h8"/></svg>';
function hpAmbEl(){
  let el=document.getElementById("hpAmbOrb");
  if(!el){
    el=document.createElement("div");
    el.id="hpAmbOrb";
    el.className="hamb-wrap";
    el.hidden=true;
    el.setAttribute("role","dialog");
    el.setAttribute("aria-label","Asisten suara AI");
    el.innerHTML='<div class="hamb-card" data-hamb-card data-hamb-orb>'+
      '<div class="hamb-glow" aria-hidden="true"><span class="hamb-wave w1"></span><span class="hamb-wave w2"></span></div>'+
      '<button type="button" class="hamb-k" data-hamb-ketik aria-label="Beralih ke ketik" title="Beralih ke ketik">'+TNY_KBD_SVG+'</button>'+
      '<div class="hamb-bd"><b class="hamb-st" data-hamb-st></b><small class="hamb-sub" data-hamb-sub></small></div>'+
      '<button type="button" class="hamb-stop" data-hamb-stop>Selesai</button>'+
      '</div>';
    document.body.appendChild(el);
  }
  return el;
}
let hpAmbHideT=0;
function hpAmbRender(instant){
  const el=hpAmbEl(),s=sua;
  if(!s||!s.ambient){
    el.classList.remove("on");
    clearTimeout(hpAmbHideT);hpAmbHideT=0;
    if(instant||el.hidden){
      el.hidden=true;
      document.body.classList.remove("hp-amb-on","hp-amb-sheet");
      return;
    }
    // Biarkan tombol footer tetap tersembunyi selama kapsul meluncur keluar (~240 md) agar tidak terjadi tekan tembus.
    hpAmbHideT=setTimeout(()=>{
      hpAmbHideT=0;
      if(sua&&sua.ambient)return;
      el.hidden=true;
      document.body.classList.remove("hp-amb-on","hp-amb-sheet");
    },240);
    return;
  }
  clearTimeout(hpAmbHideT);hpAmbHideT=0;
  document.body.classList.add("hp-amb-on");
  const topO=typeof hpTop==="function"?hpTop()?.o:"";
  document.body.classList.toggle("hp-amb-sheet",topO==="lapor"||topO==="detail");
  el.hidden=false;
  const card=$("[data-hamb-card]",el),stEl=$("[data-hamb-st]",el),subEl=$("[data-hamb-sub]",el);
  if(card)card.dataset.state=s.st||"dengar";
  if(stEl)stEl.textContent=TNY_AMB_STATUS[s.st]||"Silakan bicara...";
  if(subEl)subEl.textContent=s.targetLabel||"Formulir aktif";
  requestAnimationFrame(()=>{if(sua&&sua.ambient)el.classList.add("on");});
}
function hpAmbientSuaraMulai(){
  if(!hpTanyaAda())return;
  if(!tnySuaraBisa()){hpOpen("tanya");return;}
  hpSuaraMulai({ambient:true});
}
// Transkrip: potongan teks digabung ke pesan suara terakhir dari pihak yang sama selama gilirannya belum selesai.
// Pada mode suara melayang (ambient), transkrip sengaja tidak ditampilkan ke layar.
function tnyTulis(r,teks){
  if(!teks||sua?.ambient)return;const last=tny.m[tny.m.length-1];
  if(last&&last.r===r&&last.v&&!last.done){
    last.t+=teks;
    // Perbarui gelembung terakhir saja di tempat agar tombol formulir di pesan lain tidak terganggu saat bot bicara.
    if(hpTop()?.o==="tanya"){
      const list=$(".htnl",hpSheet),el=list?.lastElementChild;
      if(el&&el.dataset.mi===String(tny.m.length-1)&&el.classList.contains(r==="u"?"me":"bot")){
        const sp=$("span",el);if(sp){if(r==="u")sp.textContent=last.t;else sp.innerHTML=tnyFormat(last.t);}
        tnyStatusSync();
        const box=$(".hs-b",hpSheet);if(box)box.scrollTop=box.scrollHeight;
        return;
      }
    }
  }else tny.m.push({r,t:teks.replace(/^\s+/,""),v:1});
  tnyStatusSync();tnyGambarNanti();
}
function tnySelesaiGiliran(){tny.m.forEach(x=>{if(x.v)x.done=true;});tnyGambarNanti();}
// Batas waktu per tahap: tanpa ini, izin mikrofon yang tidak pernah muncul (PWA di HP) membuat sesi diam selamanya.
function tnyBatas(p,ms,kode){let t;return Promise.race([p,new Promise((_,j)=>{t=setTimeout(()=>{const e=new Error(kode);e.name="TnyWaktu";j(e);},ms);})]).finally(()=>clearTimeout(t));}
const tnyAndroid=()=>/Android/i.test(navigator.userAgent),tnyApple=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function tnyPesanIzin(){
  if(tnyAndroid())return "Mikrofon belum diizinkan. Di Android: tekan lama ikon aplikasi Portal CEDC > Info aplikasi (ⓘ) > Izin > Mikrofon > Izinkan. Bila tidak ada, buka Chrome > ⋮ > Setelan > Setelan situs > Mikrofon, lalu izinkan ilmanakbareffendi.github.io. Setelah itu tutup aplikasi, buka lagi, dan ketuk mikrofon.";
  if(tnyApple())return "Mikrofon belum diizinkan. Di iPhone/iPad: buka Pengaturan > Aplikasi > Safari > Mikrofon, pilih Tanya atau Izinkan. Pastikan juga Pengaturan > Durasi Layar tidak membatasi mikrofon. Lalu tutup aplikasi Portal CEDC (geser dari daftar aplikasi), buka lagi, ketuk mikrofon, dan pilih Izinkan.";
  return "Mikrofon belum diizinkan. Klik ikon gembok di samping alamat situs, izinkan Mikrofon, lalu coba lagi.";
}
async function hpSuaraMulai(opts={}){
  if(sua||tny.sibuk)return;
  const ambient=!!(opts&&opts.ambient);
  if(!tnySuaraBisa()){
    if(ambient){hpOpen("tanya");return;}
    tny.m.push({r:"b",t:"Perangkat atau browser ini belum mendukung tanya suara. Pakai tanya ketik.",e:true});hpTanyaGambar();return;
  }
  const kInfo=typeof tnyKonteks==="function"?tnyKonteks():{};
  const s={st:"izin",turnDone:true,ambient,targetLayar:ambient?(hpTop()?.o||""):"",targetLabel:ambient?(kInfo.kegiatanJudul||kInfo.programNama||"Formulir aktif"):""};
  sua=s;
  if(ambient)hpAmbRender();else hpTanyaGambar();
  const hidup=()=>sua===s;
  try{
    // 1) masih di dalam ketukan: audio dibuat dan dihidupkan; mikrofon, worklet, dan token berjalan PARALEL agar cepat.
    s.cin=new AudioContext();s.cout=new AudioContext();
    s.cin.resume?.().catch(()=>{});s.cout.resume?.().catch(()=>{});
    const workletP=tnyBatas(s.cin.audioWorklet.addModule(TNY_WORKLET),15000,"audio");
    workletP.catch(()=>{});
    const minta=navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    const izin=await navigator.permissions?.query({name:"microphone"}).catch(()=>null);
    if(izin?.state==="denied"){minta.then(x=>x.getTracks().forEach(t=>t.stop()),()=>{});const e=new Error("ditolak");e.name="NotAllowedError";throw e;}
    // Ambil token paralel bila izin sudah granted atau sudah ada pra-muat segar; konsumsi sekali pakai.
    const kNow=tnyPraKunci(),pakaiPra=!ambient&&tnyPra&&tnyPra.k===kNow&&Date.now()-tnyPra.t<42000?tnyPra:null;
    if(pakaiPra)tnyPra=null;
    const riw=ambient?[]:tnyRiwayat(10),konteks=typeof tnyKonteks==="function"?tnyKonteks():undefined;
    const ambilToken=()=>tnyBatas(pakaiPra?pakaiPra.p.then(v=>v||CEDCPilot.bridge(google,"botSuara",{riwayat:riw,konteks})):CEDCPilot.bridge(google,"botSuara",{riwayat:riw,konteks}),20000,"token");
    let tokenP=null;
    if(pakaiPra||izin?.state==="granted"){tokenP=ambilToken();tokenP.catch(()=>{});}
    const stream=await tnyBatas(minta,15000,"izin");
    if(!hidup()){stream.getTracks().forEach(t=>t.stop());return;}
    s.stream=stream;s.st="token";tnyStatusSync();if(!ambient)hpTanyaGambar(true);
    tnyKeluarSiap(s);
    if(!tokenP)tokenP=ambilToken();
    const [,r]=await Promise.all([workletP,tokenP]);
    if(!hidup())return;
    s.sisa=r.sisa;s.st="sambung";
    if(!ambient&&!(r.setup?.tools||[]).some(t=>(t.functionDeclarations||[]).length))tny.m.push({r:"b",t:"Catatan: server portal belum versi terbaru, jadi Tanya suara belum bisa mengisi formulir kegiatan atau program. Minta admin men-deploy server terbaru (New version pada deployment API).",e:true});
    tnyStatusSync();if(!ambient)hpTanyaGambar(true);
    // 3) sambungan langsung ke Google
    const ws=new WebSocket(TNY_WS+"?access_token="+encodeURIComponent(r.token));s.ws=ws;
    ws.onopen=()=>ws.send(JSON.stringify({setup:r.setup}));
    ws.onmessage=async e=>{let d;try{d=JSON.parse(typeof e.data==="string"?e.data:await (e.data.text?e.data.text():new Response(e.data).text()));}catch{return;}if(hidup())tnyPesan(d);};
    ws.onerror=()=>{if(hidup())hpSuaraStop("Sambungan suara terputus. Periksa internet, lalu coba lagi atau pakai tanya ketik.");};
    ws.onclose=e=>{if(!hidup())return;hpSuaraStop(s.siap&&(e.code===1000||e.code===1005)?"":"Sesi suara ditutup Google ("+e.code+(e.reason?": "+String(e.reason).slice(0,120):"")+").");};
    s.tunggu=setTimeout(()=>{if(hidup()&&!s.siap)hpSuaraStop("Google tidak menjawab. Periksa internet, lalu coba lagi.");},15000);
    s.batas=setTimeout(()=>{if(hidup())hpSuaraStop("Sesi suara selesai ("+r.menit+" menit).");},r.menit*60000);
  }catch(err){
    if(!hidup())return;
    const m=String(err?.message||err||""),n=String(err?.name||"");
    hpSuaraStop(/NotAllowed|Permission|Security/i.test(n)||/denied|ditolak/i.test(m)||(n==="TnyWaktu"&&m==="izin")?tnyPesanIzin()
      :/NotFound|NotReadable|Overconstrained/i.test(n)?"Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain. Tutup aplikasi lain yang memakai mikrofon, lalu coba lagi."
      :n==="TnyWaktu"?"Tanya suara gagal dimulai (tahap "+m+" terlalu lama). Periksa internet, lalu coba lagi."
      :m.slice(0,300)||"Tanya suara gagal dimulai.");
  }
}
// Gelombang: bergerak hanya bila ada suara (mikrofon saat mendengarkan, suara bot saat menjawab). Tinggi batang diatur
// langsung (bukan menggambar ulang panel) supaya tombol Selesai tidak ikut terganti saat ditekan.
let tnyLvMic=0,tnyLvSmooth=0;
function tnyGelombang(){
  const s=sua;if(!s)return;
  // Penjaga kesehatan sesi (tiap ~1 dtk): jangan biarkan sesi tampak hidup padahal WS/mikrofon mati.
  const now=Date.now();
  if(s.siap&&now-(s.cek||0)>1000){
    s.cek=now;
    if(s.ws&&s.ws.readyState>1){hpSuaraStop("Sambungan suara terputus. Ketuk tombol suara untuk mulai lagi.");return;}
    const tr=s.stream?.getAudioTracks?.()[0];
    if(tr&&tr.readyState==="ended"){hpSuaraStop("Mikrofon terputus. Ketuk tombol suara untuk mulai lagi.");return;}
    if(s.cin&&s.cin.state==="suspended")s.cin.resume?.().catch(()=>{});
    if(s.cin2&&s.cin2.state==="suspended")s.cin2.resume?.().catch(()=>{});
  }
  s.raf=requestAnimationFrame(tnyGelombang);
  let lv=0;
  if(s.ana){const b=s.tb||(s.tb=new Float32Array(s.ana.fftSize));s.ana.getFloatTimeDomainData(b);let q=0;for(let i=0;i<b.length;i++)q+=b[i]*b[i];lv=Math.sqrt(q/b.length);}
  if(s.st==="dengar"||!(s.srcs&&s.srcs.length))lv=Math.max(lv,tnyLvMic);
  const rawK=Math.min(1,Math.max(0,(lv-.010)*9.5));
  // Low-pass filter lembut (60 fps) agar gerak orb dan gelombang terasa fluid seperti animasi native iPhone.
  tnyLvSmooth=tnyLvSmooth+(rawK-tnyLvSmooth)*(rawK>tnyLvSmooth?.24:.12);
  const k=tnyLvSmooth,t=performance.now()/140;
  const bars=document.querySelectorAll(".htnw i,.hamb-waves i");
  bars.forEach((el,i)=>{el.style.height=(k>.015?4+k*15*(.55+.45*Math.abs(Math.sin(t+i*1.25))):4)+"px";});
  if(s.ambient){const orb=document.querySelector("[data-hamb-orb]");if(orb)orb.style.setProperty("--lv",k.toFixed(3));}
}
function tnyPesan(d){
  if(!sua)return;
  if(d.setupComplete){
    // Konteks percakapan sebelumnya sudah ikut di setup.systemInstruction dari server (tanpa clientContent turnComplete:false).
    sua.st="dengar";sua.siap=true;sua.turnDone=true;clearTimeout(sua.tunggu);sua.cout.resume?.().catch(()=>{});
    tnyMikMulai(sua);tnyStatusSync();if(!sua.ambient)hpTanyaGambar(true);if(!sua.raf)tnyGelombang();return;
  }
  // Bot memanggil alat: pada mode ambient langsung terapkan rekomendasi ke formulir terbuka; pada mode chat siapkan tombol draf.
  if(d.toolCall){
    const fc=d.toolCall.functionCalls||[],K=globalThis.CEDC_BOT_KEGIATAN;let hasil=null;
    let galat="",langsungOk=false;
    const curTop=hpTop(),kAktif=typeof tnyKonteks==="function"?tnyKonteks():{};
    const jawab=fc.map(f=>{
      const src=f?.args&&typeof f.args==="object"?f.args:{};
      let fUse=f?{...f,args:src}:f;
      if(f){
        const refCand=(curTop?.o==="lapor"||curTop?.o==="detail")&&curTop.id?String(curTop.id).slice(0,12):String(kAktif.kegiatanRef||"").slice(0,12);
        const progCand=curTop?.o==="lengkapi"&&curTop.id?String(curTop.id):String(kAktif.programId||"");
        if((f.name==="lapor_kegiatan"||f.name==="ubah_kegiatan"||f.name==="batalkan_kegiatan")&&!(K&&K.ref?K.ref(src.ref):String(src.ref||"").trim())&&refCand){
          fUse={...f,args:{...src,ref:refCand}};
        }else if(f.name==="isi_laporan_program"&&!(K&&K.saring?K.saring(src.program):String(src.program||"").trim())&&progCand){
          fUse={...f,args:{...src,program:progCand}};
        }
      }
      const h=K&&K.bacaPanggilan(fUse,{pustaka:db.pustaka,konteks:kAktif});
      if(h&&h.jenis==="lapor"&&h.draf&&typeof h.draf==="object"){
        h.draf={...h.draf,statusEksplisit:!!h.draf.statusEksplisit};
      }
      const c=h&&TNY_LANJUT[h.jenis]?tnyPeriksa(h.jenis,h.draf):null;
      if(c&&c.galat){galat=galat||c.galat;return {id:f.id,name:f.name,response:{error:c.galat+" Sampaikan ke PIC."}};}
      if(h&&!hasil)hasil=h;
      if(h&&sua.ambient){
        const isDirectForm=(h.jenis==="lapor"&&(curTop?.o==="lapor"||curTop?.o==="detail"))||(h.jenis==="laporan"&&curTop?.o==="lengkapi");
        if(isDirectForm&&typeof tnyTerapkanAtauBuka==="function"){
          const res=tnyTerapkanAtauBuka(h.jenis,h.draf,{dariSuara:true,dariAmbient:true,tutupTanya:false,hanyaJikaCocok:curTop?.o!=="detail"||h.jenis!=="lapor"});
          if(res?.ok){
            langsungOk=true;
            return {id:f.id,name:f.name,response:{output:res.opened
              ?"Formulir Lapor kegiatan sudah langsung terbuka terisi rekomendasi di layar PIC (belum disimpan). Konfirmasi singkat dan tanyakan 1 hal yang masih kurang (termasuk saran bukti pendukung) bila ada."
              :"Rekomendasi sudah langsung terisi di formulir layar PIC (belum disimpan). Konfirmasi sangat singkat, lalu jika masih ada detail penting yang kosong (peserta eksternal, kendala, tindak lanjut, isian tambahan, atau saran bukti seperti foto/notulen), ajukan 1 pertanyaan lanjutan yang ramah; biarkan PIC melengkapi atau menekan Selesai."}};
          }
        }
      }
      return {id:f.id,name:f.name,response:h?{output:"Formulir sudah disiapkan sebagai tombol di layar PIC (belum terbuka). Tanyakan apakah ada kegiatan lain atau perubahan. Formulir terbuka saat PIC menekan Selesai."}
        :{error:"Formulir belum bisa diisi, yang kurang atau tidak terbaca: "+((K&&K.kurang(fUse))||"rincian")+". Tanyakan ke PIC lalu panggil lagi."}};
    });
    try{sua.ws.send(JSON.stringify({toolResponse:{functionResponses:jawab}}));}catch{}
    if(sua.ambient){
      if(langsungOk){
        sua.applied=true;sua.st="diterapkan";hpAmbRender();
        if(typeof snack==="function")snack("Rekomendasi AI diterapkan ke formulir.");
      }else if(hasil){
        sua.draf=hasil;sua.st="diterapkan";hpAmbRender();
      }else if(galat&&typeof snack==="function"){
        snack(galat);
      }
      return;
    }
    // 19 Des (masukan Ilman): sesi suara chat TIDAK langsung diakhiri; formulir disiapkan sebagai tombol dan terbuka saat PIC menekan Selesai.
    if(hasil){tnySelesaiGiliran();tny.m.push({r:"b",t:K.pesanDraf(hasil,{programs:db.programs}),d:hasil.draf,j:hasil.jenis});sua.draf=hasil;tnyGambarNanti();}
    else if(galat){tnySelesaiGiliran();tny.m.push({r:"b",t:galat,e:true});tnyGambarNanti();}
    else{tnySelesaiGiliran();tny.m.push({r:"b",t:"Bot mencoba mengisi formulir, tetapi "+((K&&fc[0]&&K.kurang(fc[0]))||"rinciannya")+" belum jelas. Sebutkan lagi, misalnya \"Jumat 19 Desember pukul 10\".",e:true});tnyGambarNanti();}
    return;
  }
  if(d.goAway){hpSuaraStop("Sesi suara diakhiri Google. Ketuk mikrofon untuk mulai lagi.");return;}
  const c=d.serverContent;if(!c)return;
  if(c.inputTranscription?.text)tnyTulis("u",c.inputTranscription.text);
  const adaAudio=(c.modelTurn?.parts||[]).some(p=>!!p.inlineData?.data);
  if(adaAudio){sua.turnDone=false;if(!sua.applied)sua.st="bicara";tnyStatusSync();(c.modelTurn?.parts||[]).forEach(p=>{if(p.inlineData?.data)tnyPutar(sua,tnyDariB64(p.inlineData.data));});}
  if(c.outputTranscription?.text){if(!sua.turnDone&&!sua.applied)sua.st="bicara";tnyTulis("b",c.outputTranscription.text);}
  if(c.interrupted){tnyDiam(sua);sua.st="dengar";sua.turnDone=true;tnyStatusSync();tnySelesaiGiliran();}
  if(c.turnComplete||c.interactionStatus==="IDLE"){
    sua.turnDone=true;
    // Pada mode ambient, tetap terbuka sabar menunggu PIC menjawab pertanyaan lanjutan atau menekan Selesai.
    sua.st=sua.ambient&&sua.applied?"diterapkan":"dengar";
    tnyStatusSync();tnySelesaiGiliran();
  }
}
// Mikrofon -> Google. Jalur utama AudioWorklet; node rekam disambung ke tujuan lewat gain 0 (Chrome Android hanya
// memproses node yang tersambung ke tujuan). Penjaga: bila 2 dtk tanpa potongan suara, audio dihidupkan lagi; 4,5 dtk:
// jalur cadangan ScriptProcessor di AudioContext baru; 8 dtk: berhenti dengan keterangan diagnosis.
function tnyKirimMik(s,f){
  if(sua!==s)return;s.n=(s.n||0)+1;s.lastMic=Date.now();let q=0;for(let i=0;i<f.length;i++)q+=f[i]*f[i];tnyLvMic=Math.sqrt(q/f.length);
  if(s.ws?.readyState===1)s.ws.send(JSON.stringify({realtimeInput:{audio:{mimeType:"audio/pcm;rate=16000",data:tnyKeB64(f)}}}));
}
function tnyMikMulai(s){
  s.n=0;s.lastMic=Date.now();
  const tr=s.stream?.getAudioTracks?.()[0];
  if(tr)tr.addEventListener("ended",()=>{if(sua===s)hpSuaraStop("Mikrofon terputus. Ketuk tombol suara untuk mulai lagi.");},{once:true});
  try{
    const src=s.cin.createMediaStreamSource(s.stream),rek=new AudioWorkletNode(s.cin,"tny-rekam"),nol=s.cin.createGain();nol.gain.value=0;
    rek.port.onmessage=e=>tnyKirimMik(s,e.data);src.connect(rek);rek.connect(nol);nol.connect(s.cin.destination);Object.assign(s,{src,rek,nol});
  }catch(e){s.jalur="galat worklet: "+String(e?.message||e).slice(0,80);}
  s.jaga=[setTimeout(()=>{if(sua===s&&!s.n)s.cin.resume?.().catch(()=>{});},2000),
    setTimeout(()=>{if(sua===s&&!s.n)tnyMikCadangan(s);},4500),
    setTimeout(()=>{if(sua===s&&!s.n){const t=s.stream?.getAudioTracks?.()[0];
      hpSuaraStop("Mikrofon terbuka tetapi suaranya tidak masuk ke aplikasi. Tutup aplikasi lain yang memakai mikrofon (telepon, perekam, WhatsApp), lalu coba lagi. Keterangan teknis: audio "+(s.cin?.state||"-")+"/"+(s.cin2?.state||"-")+", mikrofon "+(t?t.readyState+(t.muted?" bisu":""):"-")+", laju "+(s.cin?.sampleRate||"-")+(s.jalur?", "+s.jalur:"")+".");}},8000)];
}
function tnyMikCadangan(s){
  try{
    s.src?.disconnect();s.rek?.disconnect();
    const c=new AudioContext();s.cin2=c;c.resume?.().catch(()=>{});
    const src=c.createMediaStreamSource(s.stream),sp=c.createScriptProcessor(4096,1,1),r=c.sampleRate/16000,buf=new Float32Array(512);
    let i=0,pos=0,acc=0,n=0;
    sp.onaudioprocess=e=>{const ch=e.inputBuffer.getChannelData(0);
      for(let k=0;k<ch.length;k++){acc+=ch[k];n++;pos++;if(pos>=r){pos-=r;buf[i++]=acc/n;acc=0;n=0;if(i===512){tnyKirimMik(s,buf.slice());i=0;}}}};
    src.connect(sp);sp.connect(c.destination);Object.assign(s,{src2:src,sp});s.jalur="jalur cadangan";
  }catch(e){s.jalur="galat cadangan: "+String(e?.message||e).slice(0,80);}
}
// Suara bot (PCM 24 kHz) diputar sebagai potongan AudioBuffer berurutan di AudioContext laju bawaan perangkat; browser
// yang menyesuaikan laju. (Sebelumnya AudioContext 24 kHz + worklet: di Chrome Android HP Ilman tidak berbunyi.)
function tnyKeluarSiap(s){
  s.ana=s.cout.createAnalyser();s.ana.fftSize=512;s.ana.connect(s.cout.destination);s.srcs=[];s.tNext=0;
}
function tnyKeluarBaru(s){try{s.cout.close();}catch{}s.cout=new AudioContext();s.cout.resume?.().catch(()=>{});tnyKeluarSiap(s);}
function tnyPutar(s,f){
  if(!s||!f.length)return;
  let c=s.cout;
  if(c.state!=="running"){c.resume?.().catch(()=>{});
    // Tidak kunjung berjalan (Android memindah audio saat mikrofon dibuka): ganti dengan AudioContext baru.
    if(!s.mati0)s.mati0=Date.now();else if(Date.now()-s.mati0>1200){s.mati0=0;tnyKeluarBaru(s);c=s.cout;}}
  else s.mati0=0;
  const b=c.createBuffer(1,f.length,24000);b.copyToChannel(f,0);
  const x=c.createBufferSource();x.buffer=b;x.connect(s.ana);
  const t=Math.max(c.currentTime+0.04,s.tNext||0);x.start(t);s.tNext=t+b.duration;
  s.srcs.push(x);x.onended=()=>{const i=s.srcs.indexOf(x);if(i>=0)s.srcs.splice(i,1);};
}
function tnyDiam(s){if(!s)return;(s.srcs||[]).forEach(x=>{try{x.stop();}catch{}});s.srcs=[];s.tNext=0;}
// Transisi halus saat membuka formulir dari sesi suara (Selesai atau tombol formulir):
// memberi jeda napas (~420 md) agar jari benar-benar terangkat dan tidak salah tekan tombol Terbitkan/Simpan,
// lalu lembar formulir meluncur masuk dengan gerak fluid.
function tnyBukaHalus(jenis,draf,jeda=420){
  tnyTahanKirim=Date.now()+jeda+900;
  const mulai=()=>{
    if(hpTop()?.o!=="tanya")return;
    const buka=()=>{
      if(hpTop()?.o!=="tanya")return;
      tnyBukaDraf(jenis,draf,true);
      const box=HPFULL.includes(hpTop()?.o)?hpFull:hpSheet;
      if(box&&!box.hidden&&typeof hpAnim==="function"){
        const masuk=hpW()?[{transform:"translateX(28px)",opacity:.25},{transform:"none",opacity:1}]
          :[{transform:"translateY(56px)",opacity:.25},{transform:"none",opacity:1}];
        hpAnim(box,masuk,300,"cubic-bezier(.22,1,.36,1)").then(()=>{if(box===hpSheet)hpSheetReset();else box.getAnimations?.().forEach(a=>a.cancel());});
        const ft=$(".hs-f .hbig",box);
        if(ft)hpAnim(ft,[{opacity:.35,transform:"translateY(6px)"},{opacity:1,transform:"none"}],320,"cubic-bezier(.22,1,.36,1)").then(()=>ft.getAnimations?.().forEach(a=>a.cancel()));
      }
    };
    if(!hpSheet.hidden&&typeof hpAnim==="function"){
      const keluar=hpW()?[{opacity:1,transform:"none"},{opacity:.7,transform:"translateX(14px)"}]
        :[{opacity:1,transform:"none"},{opacity:.75,transform:"translateY(20px)"}];
      hpAnim(hpSheet,keluar,180,"cubic-bezier(.4,0,1,1)").then(()=>{hpSheetReset();buka();});
    }else buka();
  };
  setTimeout(mulai,Math.max(0,jeda-180));
}
// buka=true (tombol Selesai): formulir terakhir yang disiapkan bot dibuka halus setelah sesi berakhir.
function hpSuaraStop(pesan,buka){
  const s=sua;sua=null;if(!s)return;
  clearTimeout(s.batas);clearTimeout(s.tunggu);clearTimeout(s.autoTutup);clearTimeout(tnyRT);tnyRT=0;cancelAnimationFrame(s.raf);(s.jaga||[]).forEach(clearTimeout);tnyLvMic=0;tnyLvSmooth=0;tnyPraBatal();
  try{s.src?.disconnect();s.rek?.disconnect();s.nol?.disconnect();s.src2?.disconnect();s.sp?.disconnect();}catch{}
  try{s.stream?.getTracks().forEach(t=>t.stop());}catch{}
  try{if(s.ws&&s.ws.readyState<2)s.ws.close(1000);}catch{}
  tnyDiam(s);try{s.cin?.close();s.cout?.close();s.cin2?.close();}catch{}
  if(typeof s.sisa==="number")tny.sisaSuara=s.sisa;
  if(s.ambient){
    hpAmbRender(!!(buka&&s.draf&&!s.applied));
    if(pesan&&typeof snack==="function")snack(pesan);
    if(buka&&s.draf&&!s.applied){
      if(typeof tnyTerapkanAtauBuka==="function")tnyTerapkanAtauBuka(s.draf.jenis,s.draf.draf,{dariSuara:true});
      else tnyBukaDraf(s.draf.jenis,s.draf.draf,true);
    }
    return;
  }
  tnySelesaiGiliran();
  if(pesan)tny.m.push({r:"b",t:pesan,e:/gagal|ditolak|terputus|belum|habis|ditutup/i.test(pesan)});
  hpTanyaGambar();
  if(buka&&s.draf&&hpTop()?.o==="tanya")tnyBukaHalus(s.draf.jenis,s.draf.draf,440);
}
// Panel ditutup atau halaman disembunyikan: hentikan mikrofon.
document.addEventListener("visibilitychange",()=>{if(document.hidden&&sua)hpSuaraStop("");});
const TNY_STATUS={izin:"Meminta izin mikrofon...",token:"Menyiapkan...",sambung:"Menyambung...",dengar:"Mendengarkan. Silakan bicara.",bicara:"Tanya CEDC menjawab..."};
// Selesai & Buka formulir pada lembar chat bereaksi saat jari menyentuh (supaya tidak hilang saat transkrip masuk).
// Untuk kapsul ambient (#hpAmbOrb), pointerdown hanya menahan propagasi dan aksi berjalan saat click
// (setelah jari diangkat) supaya tombol Simpan/Lapor di belakangnya tidak pernah menerima efek tekan tembus.
document.addEventListener("pointerdown",e=>{
  if(e.target.closest?.("#hpAmbOrb")){e.stopPropagation();return;}
  if(!sua)return;
  if(e.target.closest?.('[data-hact="suara-stop"]')){e.preventDefault();tnyTahanKirim=Date.now()+1400;hpSuaraStop("",true);return;}
  const drafBtn=e.target.closest?.('[data-hact="tanya-draf"]');
  if(drafBtn){e.preventDefault();tnyTahanKirim=Date.now()+1200;const x=tny.m[+drafBtn.dataset.i];if(!x)return;sua.draf=null;hpSuaraStop("");tnyBukaHalus(x.j,x.d,260);}
},true);
document.addEventListener("click",e=>{
  if(e.target.closest?.("[data-hamb-stop]")){
    e.preventDefault();e.stopPropagation();
    tnyTahanKirim=Date.now()+900;
    if(sua)hpSuaraStop("",true);else hpAmbRender();
    return;
  }
  if(e.target.closest?.("[data-hamb-ketik]")){
    e.preventDefault();e.stopPropagation();
    if(sua)hpSuaraStop("");
    hpAmbRender(true);
    const cur=hpTop();
    if(cur?.o==="lapor"&&$("#hpLap")&&typeof hpLaporSync==="function"){hpLaporSync(cur);hpReplace();}
    hpOpen("tanya",null,true);
    return;
  }
},true);

// ===== 12_mulai.js
// Mulai: pendengar umum (laci, pencarian HP, filter unit, formulir) dan pemuatan sesi.
$("#snackU").addEventListener("click",async()=>{const f=undoFn;undoFn=null;$("#snack").classList.remove("on");if(f)try{await f();}catch(e){fail(e);}});
$("#menuBtn").addEventListener("click",()=>document.body.classList.toggle("drawer-on"));
$("#searchBtn").addEventListener("click",()=>{document.body.classList.add("search-on");qin.focus();});
$("#helpBtn").addEventListener("click",help);
$("#scrim").addEventListener("click",()=>{document.body.classList.remove("drawer-on","search-on");closePanel();});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden&&!dlg.open)closePanel();});
dlg.addEventListener("close",()=>{dlg.innerHTML="";});
$("#units").addEventListener("change",e=>{const u=e.target.value;e.target.checked?off.delete(u):off.add(u);ls.set(FKEY,[...off]);render();});
unitSel.addEventListener("change",()=>{unit=unitSel.value;active="";draft={};closePanel();render();});
document.addEventListener("input",e=>{
  const f=e.target.form;
  if(f?.id==="activity-form"){edSync();$("#form-error").hidden=true;}
  if(e.target.id==="new-name"){const s=m.suggestions(unit,e.target.value);$("#suggest").textContent=s?"Contoh: "+s.name+". "+s.example:"Sebutkan luaran agar indikatornya bisa dibedakan.";}
});
document.addEventListener("change",e=>{
  if(e.target.id==="res-status")syncResult();
  if(e.target.form?.id==="activity-form")edSync();
});
async function submitActivity(f){
  const b=$("#publish-activity");if(b.disabled)return;b.disabled=true;
  try{
    const a=await publishNew(readForm(f));draft={};lastDrop=a.id;
    go({p:"kegiatan",v:["bulan","jadwal","hari"].includes(view)?view:"minggu",d:a.day});openPanel(a.id);
    if(a.meet==="pending")finishLater(a);else snack(live?"Agenda tersimpan di Master Agenda CEDC UNPRI."+(a.guests.length?" Undangan email dikirim ke PIC unit.":""):"Simulasi: agenda terbit.");
  }catch(err){b.disabled=false;throw err;}
}
async function submitProgram(f){
  const a=act(f.dataset.id),defs=$$(".def",f).map(el=>Object.fromEntries($$("[data-field]",el).map(x=>[x.dataset.field,x.value])));
  const d=new FormData(f),j=jadwalCek(jadwalMentah(f),{dibuat:today().slice(0,7)}),p=m.addProgram({...db,programs:[...db.programs]},unit,uuid(),d.get("name"),d.get("goal"),defs);
  p.jadwal=j;await persist("program",p);db.programs.push(p);save();
  if(a){const u=m.classify(db,unit,{...a},"report",p.id);await persist("activity",u);Object.assign(a,u);save();}
  if(f.dataset.from==="buat"){draft.program=p.id;draft.lapor=true;dlg.close();render();snack("Program tersimpan dan terpilih untuk kegiatan ini.");return;}
  active=p.id;dlg.close();go({p:"laporan",prog:p.id,m:a?(a.actual||a.day).slice(0,7):route.m});
  snack("Program tersimpan. Laporan bulanannya belum dibuat.");
}
const errBox={"activity-form":"#form-error","report-form":"#report-error","program-form":"#dlg-error","jadwal-form":"#dlg-error"};
document.addEventListener("submit",async e=>{
  const f=e.target;e.preventDefault();
  try{
    if(f.id==="activity-form")await submitActivity(f);
    else if(f.id==="link-form")await classify(f.dataset.id,"report",new FormData(f).get("program"),toAgenda());
    else if(f.id==="result-form"){
      const d=new FormData(f),original=act(f.dataset.id),a=m.recordResult(db,unit,{...original},d.get("status"),d.get("actual"),Object.fromEntries(d));
      await persist("activity",a);Object.assign(original,a);save();pmode="";render();detail();
      snack(a.status==="done"?"Hasil tersimpan. Status: Terlaksana.":a.status==="cancelled"?"Kegiatan dicatat dibatalkan.":"Status kegiatan tersimpan.");
    }
    else if(f.id==="program-form")await submitProgram(f);
    else if(f.id==="jadwal-form")await submitJadwal(f);
    else if(f.id==="report-form"){
      const p=prg(active),d=new FormData(f);
      const raw=Object.fromEntries(p.indicators.map(i=>[i.id,{target:d.get("target-"+i.id),actual:d.get("actual-"+i.id),stage:d.get("stage-"+i.id),noActivity:d.has("zero-"+i.id)}]));
      await saveReport(p,raw,d.get("notes"),$('button[type="submit"]',f));
    }
  }catch(err){
    const box=errBox[f.id]&&$(errBox[f.id]);
    if(box){box.textContent=String(err?.message||err);box.hidden=false;}else fail(err);
  }
});
// v14: foto akun dari direktori UNPRI bila ada (sess.photo, https googleusercontent); gagal dimuat = huruf.
function setAvatar(email,photo){
  const v=$("#ava");v.textContent=(email||"L")[0].toUpperCase();v.title=email||"Mode lokal";v.dataset.email=email||"";
  if(/^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(photo||"")){const i=new Image();i.alt="";i.referrerPolicy="no-referrer";i.onerror=()=>{i.remove();if(sess)sess.photo="";};i.src=photo;v.textContent="";v.append(i);}
}
document.addEventListener("error",e=>{if(e.target.tagName==="IMG"&&e.target.closest(".hav")&&sess){sess.photo="";e.target.replaceWith(document.createTextNode((sess.email||"L")[0].toUpperCase()));}},true);
route=norm(hist?{p:"beranda"}:{p:location.hash.slice(1)});
hpMode=hpWant();document.body.classList.toggle("hp",hpMode);hpRoot.hidden=!hpMode;
if(hpMode)hpInit();else if(hist)hist.replace(route,{},route.p);else try{history.replaceState(route,"","#"+route.p);}catch{}
unitSel.value=unit;
if(!live){
  db.activities.filter(a=>a.meet==="pending"&&!a.liveKey).forEach(finishLater);
  $("#foot").textContent="Mode lokal: data contoh tersimpan di browser ini.";setAvatar("");
}
render();
setInterval(()=>{if(route.p==="kegiatan"&&!document.hidden)render();},60000);
function startSession(s){
  sess=s;
  unitSel.innerHTML=s.units.map(u=>'<option value="'+u+'">'+u+'</option>').join("")+(s.analyst?'<option value="ANALIS">Semua unit (baca saja)</option>':"");
  unit=s.units[0]||"ANALIS";unitSel.value=unit;setAvatar(s.email,s.photo);
  $("#foot").textContent="Masuk sebagai "+s.email+". Data tersimpan di Google Sheets CEDC.";
  // v14: foto dan nama akun menyusul setelah halaman tampil (server tidak memanggil People API saat memuat halaman).
  if(live&&s.photoLater)setTimeout(()=>CEDCPilot.bridge(google,"portalFotoAkun").then(a=>{if(!sess||!a)return;sess.photo=a.photo||"";sess.name=a.name||"";setAvatar(sess.email,sess.photo);render();}).catch(()=>{}),400);
}
// v13: data awal ikut dikirim doGet (satu kali baca Sheets), jadi isi tampil tanpa menunggu panggilan server.
const awal=live?readAwal():null;
// Aplikasi mandiri: tampilkan data terakhir dari HP (bila ada) seketika, lalu ambil yang segar dari server dalam satu panggilan.
function terapkanAwal(d){
  const u0=unit,sess0=sess,bawaan0=sess&&sess.units[0];startSession(d.session);if(sess0&&u0!==bawaan0&&[...unitSel.options].some(o=>o.value===u0)){unit=u0;unitSel.value=u0;}
  if(Array.isArray(d.pustaka))db.pustaka=d.pustaka;
  if(Array.isArray(d.usulan))db.usulan=d.usulan;
  d.reports.forEach(mergeCloud);d.records.forEach(mergeRecord);cloudReady=true;recordsLoaded=true;basi=false;cloudMsg="Tersimpan di Google Sheets";render();
  if(typeof hpSyncBarUpdate==="function")hpSyncBarUpdate(false);
}
let segarTs=0,segarJalan=false;
function segarkan(){
  if(!BOOT||segarJalan)return Promise.resolve();segarJalan=true;
  if(typeof hpSyncBarUpdate==="function")hpSyncBarUpdate(true);
  return BOOT.segar().then(d=>{segarTs=Date.now();terapkanAwal(d);BOOT.simpan(d);}).catch(err=>{
    if(String(err?.message||err).indexOf("KUNCI:")===0)return;
    if(!sess){denied=String(err?.message||err);unitSel.disabled=true;}else snack("Belum bisa memperbarui. Menampilkan data terakhir.");render();
  }).finally(()=>{segarJalan=false;if(typeof hpSyncBarUpdate==="function")hpSyncBarUpdate(false);});
}
if(BOOT){
  if(awal){startSession(awal.session);if(Array.isArray(awal.pustaka))db.pustaka=awal.pustaka;if(Array.isArray(awal.usulan))db.usulan=awal.usulan;awal.reports.forEach(mergeCloud);awal.records.forEach(mergeRecord);cloudReady=true;recordsLoaded=true;basi=true;cloudMsg="Memperbarui dari server…";render();}
  segarkan();
  addEventListener("online",()=>{if(!recordsLoaded)segarkan();});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-segarTs>120000)segarkan();});
}else if(awal){startSession(awal.session);if(Array.isArray(awal.pustaka))db.pustaka=awal.pustaka;if(Array.isArray(awal.usulan))db.usulan=awal.usulan;awal.reports.forEach(mergeCloud);cloudReady=true;cloudMsg="Tersimpan di Google Sheets";awal.records.forEach(mergeRecord);recordsLoaded=true;render();}
else if(live)CEDCPilot.bridge(google,"portalSession").then(s=>{
  startSession(s);render();loadCloud();loadRecords();
}).catch(err=>{denied=String(err?.message||err);unitSel.disabled=true;render();});

// ===== 13_bingkai.js
// Sinyal ke aplikasi Portal CEDC (pembungkus PWA di GitHub Pages, repo portal-cedc) bahwa portal sudah tampil.
// targetOrigin dikunci: pesan dibuang browser bila halaman teratas bukan pembungkus resmi.
const BINGKAI="https://ilmanakbareffendi.github.io";
const kirimBingkai=(status,isi)=>{if(BOOT){BOOT.pesan(status,isi);return;}try{if(window.top!==window)window.top.postMessage({sumber:"portal-cedc",status,...(isi||{})},BINGKAI);}catch{}};
kirimBingkai("siap");
// v15 Masuk dengan Google: kunci baru disimpan pembungkus; kunci tidak sah dibuang; kunci berakhir = buka pemilih akun.
if(AWAL_APP.baru&&AWAL_APP.kunci)kirimBingkai("kunci",{kunci:AWAL_APP.kunci});
if(AWAL_APP.gagal)kirimBingkai("lupa");
globalThis.portalMintaMasuk=()=>kirimBingkai(BOOT?"habis":"masuk");
// Keluar atau ganti akun dibuka di tab Google terpisah; beri tahu pembungkus agar portal dimuat ulang saat aplikasi aktif lagi.
document.addEventListener("click",e=>{
  const t=e.target.closest?.("[data-hganti],[data-happ]");if(!t)return;
  if(t.dataset.happ){e.preventDefault();kirimBingkai(t.dataset.happ);return;}// "masuk" (pilih akun) atau "keluar"
  kirimBingkai("akun");
});

})();
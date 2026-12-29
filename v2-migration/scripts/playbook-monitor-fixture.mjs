export function monitorFile(mode,first=0,last=62){
    const rows=["보고 시작,보고 종료,계정 ID,캠페인 이름,광고 이름,광고 ID,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭,기여 설정"];
    for(let i=first;i<=last;i++){
      const date=new Date(Date.UTC(2026,8,7+i)).toISOString().slice(0,10);
      const id=i>=56&&(mode==="new"||mode==="absent"||mode==="partial"&&i===60)?"76542":"76541";
      const name=i>=56&&mode==="rename"?"Renamed":"Original";
      const border=mode.startsWith("border") && i>=56;
      const sample=mode.startsWith("sample") && i>=56;
      const spend=120000+(border && i===62 ? Number(mode.slice(6)) : 0);
      const n=border ? 20 : sample ? (mode==="sample0" ? 0 : i===62 ? Number(mode.slice(6))-24 : 4) : mode==="invalid"&&i===52?"test":i>=53&&i<56?12:24;
      rows.push([date,date,mode==="other"||(mode==="accounts"&&i===52)?99120:91887,"shop",name,id,n,"actions:offsite_conversion.fb_pixel_purchase",spend,12000,240,mode==="mixed"&&i===54?"1d_click":"7d_click"].join(","));
    }
    return {name:"private-"+mode+".csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+rows.join("\r\n"))};
}

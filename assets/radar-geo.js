/* Public map enhancements: source-visible opportunity zone reference maps and parcel identification.
   No confidential datasets, transaction records, contacts or owners are downloaded by this module. */
(() => {
 "use strict";
 const $=id=>document.getElementById(id);
 const OZ = {
  oz1:{label:"OZ 1 · 2018 designated tracts (reference)",
    url:"https://geo.dot.gov/server/rest/services/Hosted/OZ_Opportunity_Zones/FeatureServer/0",
    source:"https://www.irs.gov/credits-deductions/businesses/opportunity-zones",color:"#297cc7",limit:280},
  oz2:{label:"OZ 2 · third-party eligibility reference, NOT certified designation",
    url:"https://services6.arcgis.com/BAJNi3EgCdtQ1BCG/ArcGIS/rest/services/Opportunity_Zone_2_Eligible_Tracts/FeatureServer/0",
    source:"https://www.irs.gov/newsroom/treasury-irs-provide-guidance-to-states-for-nominating-census-tracts-as-qualified-opportunity-zones-under-the-one-big-beautiful-bill",
    color:"#b4752e",limit:280},
  ozNJ:{label:"OZ 2.0 · NJ tracts designated by U.S. Treasury (SB0682, effective Jan 1, 2027)",
    url:"https://services.arcgis.com/Aur8tCo478N3VovT/arcgis/rest/services/2026_Opportunity_Zone_2_0_Nominations/FeatureServer/0",
    source:"https://www.nj.gov/dca/news/news/2026/approved/20261029.shtml",color:"#7b3fd1",limit:280,states:['NJ'],idField:'Geography',fields:'Geography,County,Municipality,Rural'},
  ozFL:{label:"OZ 2 · FL eligible per FloridaCommerce (eligibility, not nominations)",
    url:"https://services1.arcgis.com/HpJC1O7FLVQlHgaG/arcgis/rest/services/oppzones_ustreasury_met/FeatureServer/0",
    source:"https://www.floridajobs.org/rural/opportunity-zones-program",color:"#1f9d6b",limit:280,states:['FL'],idField:'GEOID',fields:'GEOID,designatio,tract_pove,Median_Fam,MetroArea_'}
 };
 const ids=f=>f.properties?.GEOID||f.properties?.geoid10||f.properties?.GEOID10||f.properties?.GEOID20||f.properties?.Geography;
 const source=()=>window.PublicRadarBridge;
 let layers={},activeIdentify=false,requests={},retryTimers={},moveTimer=null,identifyTimer=null,identifyRequest=null;const overviewCache=new Map();let njComparisonLayers=[];
 const map=()=>source()?.getMap();
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 const note=(message,type="info")=>{
   let n=$("mapResearchNote");
   if(!n){n=document.createElement("div");n.id="mapResearchNote";n.className="map-research-note";
     (document.getElementById("workspace-mode-scan")||$("mapPanel"))?.append(n);}
   n.dataset.type=type;n.textContent=message;
 };
 function layerStatus(kind,value){const node=document.getElementById(kind+'LegendStatus');if(node){node.textContent=value;node.parentElement?.toggleAttribute('data-off',value==='Hidden');}}
 function legend(){
   const host=document.createElement('div');host.id='ozLegend';host.className='oz-legend';host.setAttribute('aria-label','Opportunity zone map legend');host.setAttribute('aria-live','polite');
   for(const [kind,d] of Object.entries(OZ)){const row=document.createElement('p'),swatch=document.createElement('span'),text=document.createElement('span'),status=document.createElement('small');swatch.className='oz-swatch';swatch.style.backgroundColor=d.color;text.textContent=d.label;status.id=kind+'LegendStatus';status.textContent='Hidden';row.setAttribute('data-off','');row.append(swatch,text,status);host.append(row);}
   const foot=document.createElement('p');foot.textContent='OZ 2 eligibility estimates do not establish final designation, tax eligibility or a publication/closing deadline.';host.append(foot);document.getElementById('mapPanel').insertBefore(host,document.querySelector('#mapPanel .map-wrap'));
 }
 function applyNJComparison(force=false){const group=layers.ozNJ,c=window.RadarOZRoundComparison;if(!group||!$('ozNJToggle')?.checked||!c)return;const enabled=c.mapEnabled(),shown=njComparisonLayers.filter(layer=>!enabled||c.mapMatches(layer.radarTractId));group.clearLayers();for(const layer of njComparisonLayers){layer.setStyle(enabled?c.mapStyle(layer.radarTractId):{color:OZ.ozNJ.color,fillColor:OZ.ozNJ.color,weight:1.7,opacity:.9,fillOpacity:.13,dashArray:null});if(layer.radarComparisonNote)layer.radarComparisonNote.textContent=enabled?'Tract reference comparison: '+c.describe(layer.radarTractId)+'. Not a parcel or tax classification.':'';}for(const layer of shown)group.addLayer(layer);if(enabled&&(force||!requests.ozNJ))layerStatus('ozNJ','On · '+shown.length+' of '+njComparisonLayers.length+' loaded designated tracts match the comparison filters');else if(!enabled&&!force&&!requests.ozNJ&&njComparisonLayers.length)layerStatus('ozNJ','On · '+njComparisonLayers.length+' loaded designated tracts; comparison filter off');}
 function queryParams(m){
   const b=m.getBounds();
   const env={xmin:b.getWest(),ymin:b.getSouth(),xmax:b.getEast(),ymax:b.getNorth(),spatialReference:{wkid:4326}};
   return {geometry:JSON.stringify(env),geometryType:"esriGeometryEnvelope",inSR:"4326",
     spatialRel:"esriSpatialRelIntersects",where:"1=1",outSR:"4326"};
 }
 async function queryLayer(uri,params,signal){
   const url=uri+"/query?"+new URLSearchParams({...params,f:params.f||"json"}).toString();
   let response;try{response=await fetch(url,{signal,credentials:"omit",mode:"cors"});}catch(e){if(!signal.aborted)e.transient=true;throw e;}
   if(!response.ok){const error=Error("The public map layer responded with HTTP "+response.status);error.transient=[408,429,500,502,503,504].includes(response.status);throw error;}
   const data=await response.json();
   if(data.error){const error=Error(data.error.message||"Map source error");error.transient=[408,429,500,502,503,504].includes(Number(data.error.code));throw error;}
   return data;
 }
 async function loadOpportunityZone(kind,{retry=false}={}){
   const m=map(),d=OZ[kind];
   if(!m||!d)return;
   clearTimeout(retryTimers[kind]);delete retryTimers[kind];requests[kind]?.abort();
   const group=layers[kind]||window.L.layerGroup().addTo(m);layers[kind]=group;
   const overview=m.getZoom()<10,center=m.getCenter(),state=center.lat>=24&&center.lat<=31.2&&center.lng>=-88&&center.lng<=-79?'FL':center.lat>=39.7&&center.lat<=42.3&&center.lng>=-80.6&&center.lng< -75.6?'PA':center.lat>=38.9&&center.lat<=41.4&&center.lng>=-75.6&&center.lng<=-73.88?'NJ':$('stateSelect')?.value||'NJ';
   const cacheKey=kind+':'+state,cached=overviewCache.get(cacheKey);
   if(overview&&cached&&Date.now()-cached.time<600000){group.clearLayers();for(const layer of cached.layers)group.addLayer(layer);if(kind==='ozNJ')njComparisonLayers=cached.layers;layerStatus(kind,'On · '+state+' state overview (approximate)');note('OZ boundaries remain on. State overview is simplified; zoom in for boundary detail.');if(kind==='ozNJ')applyNJComparison(true);return;}
   let timedOut=false;const ctrl=new AbortController(),timer=setTimeout(()=>{timedOut=true;ctrl.abort();},20000);
   requests[kind]=ctrl;layerStatus(kind,"Loading reference polygons…");note("Loading "+d.label+" from its public reference GIS layer…");
   try {
     if(d.states&&!d.states.includes(state)){group.clearLayers();if(kind==='ozNJ')njComparisonLayers=[];layerStatus(kind,'On · covers '+d.states.join(', ')+' only');note(d.label+' covers '+d.states.join(', ')+' only; nothing to show for '+state+'.');return;}
     const base=overview?{where:d.states?'1=1':(kind==='oz2'?'STUSPS':'stusps')+" = '"+state+"'",outSR:'4326'}:queryParams(m);const limit=overview?6000:d.limit;
     const c=await queryLayer(d.url,{...base,returnCountOnly:"true",returnGeometry:"false"},ctrl.signal);
     const count=Number(c.count);
     if(!Number.isInteger(count)||count<0)throw Error("The layer returned an invalid feature count");
     if(count>limit){
       throw Error("Layer reports "+count+" tracts in this area. Keeping previously loaded boundaries; zoom closer to retrieve at most "+limit+" completely.");
     }
     // The returned count is compared with the actual feature count; truncated outputs are rejected.
     const raw={features:[]};
     const size=overview?500:d.limit;
     for(let offset=0;offset<Math.max(1,count);offset+=size){const page=await queryLayer(d.url,{...base,f:'geojson',outFields:d.fields||(kind==='oz2'?'GEOID,STUSPS,OZ_2_0_Eli':'geoid10,stusps,stname'),returnGeometry:'true',maxAllowableOffset:overview?'0.003':'0.00003',geometryPrecision:overview?'4':'5',resultOffset:String(offset),resultRecordCount:String(size),...(overview?{orderByFields:(d.idField||(kind==='oz2'?'GEOID':'geoid10'))+' ASC'}:{})},ctrl.signal);if(!Array.isArray(page.features)||!page.features.length&&count||!overview&&page.exceededTransferLimit)throw Error('The public service returned incomplete tract geometries');raw.features.push(...page.features);if(raw.features.length>=count)break;}
     if(raw.features.length!==count)throw Error('The tract count did not reconcile; previous boundaries retained');
     const idList=raw.features.map(ids);if(kind==='ozFL'&&(idList.some(id=>!/^12\d{9}$/.test(String(id)))||new Set(idList).size!==idList.length||raw.features.some(f=>String(f.properties?.designatio||'').trim()!=='Meets Criteria')))throw Error('FloridaCommerce eligibility identities or designations could not be verified');if(kind==='ozNJ'&&(idList.some(id=>!/^34\d{9}$/.test(String(id)))||new Set(idList).size!==idList.length))throw Error('NJ tract identities were missing, invalid or repeated');if(overview&&new Set(idList).size!==idList.length)throw Error('Overview pages repeated tract identities; previous boundaries retained');
     if(ctrl.signal.aborted||requests[kind]!==ctrl)return;
     const selected=kind==="oz2" ? raw.features.filter(f=>{
       const value=String(f.properties?.OZ_2_0_Eli??"").trim().toLowerCase();
       return /^(yes|true|1|eligible)$/.test(value) ||
         (/\beligible\b/.test(value) && !/not|ineligible|estimated not|unlikely/.test(value));
     }) : raw.features;
     if(kind==="oz2" && raw.features.length && selected.length===0){
       throw Error("The research layer did not return a verified positive eligibility indicator in its published schema; refusing to classify tracts.");
     }
     const polygon=selected.filter(f=>f.geometry&&/polygon/i.test(f.geometry.type));
     if(polygon.length!==selected.length)throw Error("One or more tract geometries were missing");
     const staged=[];for(const feat of polygon){
       const attributes=feat.properties||{},geoid=ids(feat)||"GEOID unavailable";
       const info=kind==="ozFL"?"FloridaCommerce lists this tract as meeting the OZ 2.0 eligibility criteria (poverty "+(Number.isFinite(Number(attributes.tract_pove))?(Number(attributes.tract_pove)*100).toFixed(1)+"%":"not published")+", family income "+(attributes.Median_Fam||"not published")+"). Eligibility only: Florida's nomination list is not connected and new-round federal certification is not inferred.":kind==="ozNJ"?"Designated OZ 2.0 tract ("+[attributes.Municipality,attributes.County&&attributes.County+' County'].filter(Boolean).join(' · ')+"). Certified by U.S. Treasury (SB0682, Nov 5, 2026; effective Jan 1, 2027 – Dec 31, 2036).":kind==="oz1"?"2018/older-round designated reference; check official IRS lists":
           "Third-party 2027-round eligibility estimate only; validate GEOID against Treasury official eligibility files, and nominations/designations separately";
       const layer=window.L.geoJSON(feat,{style:{color:d.color,weight:1.7,opacity:.9,fillColor:d.color,fillOpacity:.13}});
       const popup=document.createElement("div");
       const label=document.createElement("strong");label.textContent=d.label;
       const detail=document.createElement("p");detail.textContent="Tract "+geoid+" · "+info;
       const anchor=document.createElement("a");anchor.href=d.source;anchor.textContent=kind==="ozFL"?"FloridaCommerce OZ program ↗":kind==="ozNJ"?"NJ DCA announcement ↗":"Verify against official IRS guidance ↗";anchor.target="_blank";anchor.rel="noopener noreferrer";
       popup.append(label,detail,anchor);if(kind==='ozNJ'){layer.radarTractId=String(geoid);const comparison=document.createElement('p');popup.append(comparison);layer.radarComparisonNote=comparison;}
       if(overview)popup.append(document.createTextNode(' State overview uses simplified boundaries; zoom in for detail.'));layer.bindPopup(popup);staged.push(layer);
     }
     group.clearLayers();for(const layer of staged)layer.addTo(group);if(kind==='ozNJ')njComparisonLayers=staged;if(overview)overviewCache.set(cacheKey,{time:Date.now(),layers:staged});
     const tw=polygon.length===1?"tract":"tracts";note(kind==="ozFL"?polygon.length+" Florida "+tw+" meeting OZ 2.0 eligibility per FloridaCommerce displayed. Eligibility is not nomination or certification.":kind==="ozNJ"?polygon.length+" designated New Jersey OZ 2.0 "+tw+" displayed using the NJ DCA boundary layer. U.S. Treasury designation effective Jan 1, 2027 (SB0682).":kind==="oz2"?polygon.length+" third-party eligibility-reference "+tw+" displayed. This is NOT Treasury certification or a designated OZ 2 list.":
        polygon.length+" OZ 1 reference "+tw+" displayed. Verify effective status using the official IRS tract list.","success");
     layerStatus(kind,'On · '+polygon.length+(overview?' '+state+' overview tracts (approximate)':' detailed reference '+tw+' displayed in this view'));
     if(kind==='ozNJ')applyNJComparison(true);
     // No absence inference: the checked source/viewport, not a parcel-level tract membership determination.
   }catch(e){
     if(requests[kind]!==ctrl||ctrl.signal.aborted&&!timedOut)return;
     if(kind==='ozNJ'&&!retry&&(timedOut||e.transient)){
       layerStatus(kind,'Retrying once'+(group.getLayers().length?' · previous boundaries retained':'')+'…');
       note('The NJ tract boundary source is temporarily unavailable. Retrying automatically once…','info');
       retryTimers[kind]=setTimeout(()=>{delete retryTimers[kind];if($(kind+'Toggle')?.checked)loadOpportunityZone(kind,{retry:true});},700);return;
     }
     layerStatus(kind,group.getLayers().length?'On · previous boundaries displayed; new area Unavailable':'On · boundaries Unavailable — retry or choose another area');
     note("OZ layer could not be verified: "+String(e?.message||e)+". No tract-status conclusion was made.","warning");
   }finally{if(requests[kind]===ctrl)delete requests[kind];clearTimeout(timer);}
 }
 function pointInRing(ring,lon,lat){
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[i],b=ring[j];if(!a||!b)continue;
      if(((a[1]>lat)!==(b[1]>lat))&&(lon<(b[0]-a[0])*(lat-a[1])/(b[1]-a[1])+a[0]))inside=!inside;
    }
    return inside;
  }
  function polygonContains(geometry,lon,lat){
    const polygons=geometry?.type==="Polygon"?[geometry.coordinates]:
      geometry?.type==="MultiPolygon"?geometry.coordinates:[];
    return polygons.some(rings=>Array.isArray(rings)&&rings.length>0&&pointInRing(rings[0],lon,lat)&&
      !rings.slice(1).some(hole=>pointInRing(hole,lon,lat)));
  }
  async function identifyAt(lat,lng,{subject=false}={}){
   const b=source(),state=$("stateSelect")?.value,m=map();if(!b||!m||!state)return;
   const provider=b.getSource(state,lat,lng),uri=provider?.url;if(provider?.browserAvailable===false){note(provider.unavailableReason,'warning');return;}if(!uri){note("No public parcel service is available for this state.");return;}
   if(state==="PA"&&!provider.mappings){note("Run a PA parcel scan first to verify this county source schema before identifying a parcel.","warning");return;}
   const countyFL=(state==="FL"||state==="PA")&&provider.geometry==="polygon";
   note("Looking up the parcel at that point…");m.getContainer().classList.add("identify-busy");setTimeout(()=>m.getContainer().classList.remove("identify-busy"),26000);
   const field=provider.fields;
   const span=countyFL?.0001:state==="FL"?.0007:.00002;
   const env={xmin:lng-span,ymin:lat-span,xmax:lng+span,ymax:lat+span,spatialReference:{wkid:4326}};
   const params={where:"1=1",geometry:JSON.stringify(env),geometryType:"esriGeometryEnvelope",inSR:"4326",
     spatialRel:"esriSpatialRelIntersects",outSR:"4326",outFields:field,returnGeometry:"true",
     f:"geojson",resultRecordCount:"7"};
   identifyRequest?.abort();const ctrl=new AbortController(),snapshotId=b.getMeta().scanId;identifyRequest=ctrl;const timer=setTimeout(()=>ctrl.abort(),18000);
   note(state==="FL"?"Finding published centroids near the map tap…":"Identifying the public parcel polygon at this map location…");
   try{
     const res=await queryLayer(uri,params,ctrl.signal);
     if(ctrl.signal.aborted||snapshotId!==b.getMeta().scanId)return;
     if(!Array.isArray(res.features)||res.exceededTransferLimit||!res.features.length)
       throw Error("No uniquely identifiable public parcel was returned at this location");
     let features=res.features.filter(f=>f.geometry);if(state==='PA'&&provider.provider==='northampton'){const collector=window.RadarPA.createCollector(provider,window.turf);for(const feature of features)collector.add(feature);features=collector.features();}
     if(state==="NJ"&&(features.length!==1||!polygonContains(features[0].geometry,lng,lat)))throw Error("Multiple parcel shapes intersect the tap. Zoom further in.");
     if(countyFL){
       const matched=features.filter(f=>polygonContains(f.geometry,lng,lat));
       if(matched.length!==1)throw Error("No unique county parcel polygon contains the map tap. Zoom closer and try again.");
     }
     const picked=countyFL?features.find(f=>polygonContains(f.geometry,lng,lat)):state==="FL"?features.map(f=>{
       const p=f.geometry?.coordinates||[];
       const d=Math.abs(Number(p[0])-lng)+Math.abs(Number(p[1])-lat);
       return {f,d};
     }).sort((a,b)=>a.d-b.d)[0]?.f:features[0];
     if(!picked)throw Error("The source did not publish a valid nearby geometry");
     if(subject&&!['Polygon','MultiPolygon'].includes(picked.geometry?.type))throw Error('A containing parcel polygon is required to verify the subject');
     const rec=b.ingestOne(picked,state,{lat,lon:lng},provider,{subject});
     if(!rec)throw Error("The returned feature lacks a stable parcel ID or coordinates");
     note(state==="FL"?
       (countyFL?"Clicked county parcel polygon identified by spatial hit test. Not a title survey.":"Nearest published Florida centroid displayed, not a verified clicked lot."):
       "One source polygon identified. This is a planning boundary, not a title survey.","success");
     return rec;
   }catch(e){
     if(ctrl.signal.aborted||snapshotId!==b.getMeta().scanId)return;
     note("Parcel identification unavailable: "+String(e?.message||e)+". No parcel identity was guessed.","warning");
   }finally{if(identifyRequest===ctrl)identifyRequest=null;clearTimeout(timer);m.getContainer().classList.remove('identify-busy');}
 }
 function init(){
   const m=map();if(!m||!window.L)return;legend();document.addEventListener('radar:inventory-scope',()=>applyNJComparison());
   for(const kind of Object.keys(OZ)){
     $(kind+"Toggle")?.addEventListener("change",e=>{
       if(e.target.checked)loadOpportunityZone(kind);
       else{clearTimeout(retryTimers[kind]);delete retryTimers[kind];requests[kind]?.abort();delete requests[kind];layers[kind]?.clearLayers();if(kind==='ozNJ')njComparisonLayers=[];layerStatus(kind,"Hidden");note(kind.toUpperCase()+" reference layer hidden.");}
     });
   }
   $("identifyParcel")?.addEventListener("click",()=>{
     activeIdentify=!activeIdentify;clearTimeout(identifyTimer);if(!activeIdentify)identifyRequest?.abort();if(activeIdentify)source().cancelCenterSelection();
     $("identifyParcel").setAttribute("aria-pressed",String(activeIdentify));
     $("identifyParcel").textContent=activeIdentify?"Identify · ON":"Identify parcel";
     note(activeIdentify?"Tap a map point. FL finds the nearest assessment centroid, while NJ checks mapped parcel polygons.":"Parcel identification turned off.");
   });
   m.on("dblclick",()=>{clearTimeout(identifyTimer);identifyRequest?.abort();});
   m.on("click",e=>{if(!activeIdentify||e.originalEvent?.detail>1)return;clearTimeout(identifyTimer);identifyTimer=setTimeout(()=>{if(activeIdentify)identifyAt(e.latlng.lat,e.latlng.lng);},450);});
   document.addEventListener("radar:scan-state",e=>{if(e.detail.state==='idle'){clearTimeout(identifyTimer);identifyRequest?.abort();}});
   m.on("moveend",()=>{for(const k of Object.keys(OZ))if($(k+"Toggle")?.checked){clearTimeout(retryTimers[k]);delete retryTimers[k];requests[k]?.abort();layers[k]?.clearLayers();if(k==='ozNJ')njComparisonLayers=[];layerStatus(k,"Viewport changed — refreshing…");}clearTimeout(moveTimer);moveTimer=setTimeout(()=>{for(const k of Object.keys(OZ))if($(k+"Toggle")?.checked)loadOpportunityZone(k);},300);});
   window.PublicRadarGeo={sources:OZ,loadOpportunityZone,identifyAt,getOverlayState:kind=>({requested:!!$(kind+'Toggle')?.checked,count:layers[kind]?.getLayers().length||0})};
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
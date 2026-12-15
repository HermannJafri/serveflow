// Executed in the network-intercepted browser against the real Axios adapter.
export async function workflows() {
  const {api,auth,indiaDay,shift,getDashboardSocket,resetDataset}=window.lab;
  const check=(ok,label)=>{if(!ok) throw Error("Wave 1: "+label);};
  async function reject(call,status) {
    const code=await call.then(()=>0,e=>e.response?.status);
    check(code===status,"expected "+status+" got "+code);
  }
  const read=async (path,params)=>(await api.get(path,{params})).data.data;
  const post=async (path,data)=>(await api.post(path,data)).data.data;
  const patch=async (path,data)=>(await api.patch(path,data)).data.data;
  const login=async profileId=>{
    const result=await post("/auth/dashboard/login",{profileId});
    auth().setAuth(result.user,result.accessToken,"");
  };
  await resetDataset();
  await login(1);
  const sent=[];
  const bus=getDashboardSocket();
  for(const name of ["booking:new","booking:updated","booking:assigned","booking:reassigned","booking:status_changed","booking:cancelled","payment:updated","notification:new","hero:updated","customer:updated"]){
    bus.on(name,()=>sent.push(name));
  }
  const today=indiaDay(), tomorrow=shift(today,1);
  const scope={from:today,to:today,stateId:1,hubId:1};
  const summary=()=>read("/stats/home/bookings",scope);
  const before=await summary();
  const signups=async()=> (await read("/reports/users",{dateFrom:today,dateTo:today,hubId:1})).summary.total;
  const current=await signups();
  check((await read("/customers/stats")).total===200,"customer seed");
  check((await read("/heroes/stats")).total===50,"hero seed");
  await reject(post("/customers",{name:"A",phone:"123"}),422);
  const customer={name:"Demo Meera",phone:"0009000001",address:"9 Lotus Lane",hubId:1};
  const c=await post("/customers",customer);
  await reject(post("/customers",customer),409);
  check(await signups()===current+1,"signups");
  await api.put("/customers/"+c.id,{name:"Demo Neha",version:c.version});
  await reject(api.put("/customers/"+c.id,{name:"Stale",version:c.version}),409);
  check((await read("/customers",{search:"Demo Neha",nearHubId:1,joinedFrom:today})).total===1,"customer filters");
  await patch("/customers/"+c.id+"/toggle",{version:2});
  check(!(await read("/customers/"+c.id)).isActive,"customer deactivated");
  await patch("/customers/"+c.id+"/toggle",{version:3});
  const hero=await post("/heroes",{name:"Test Hero",phone:"0009000002",serviceIds:[4],hubId:1});
  const heroPath="/heroes/"+hero.id;
  await reject(api.put(heroPath,{serviceIds:[999]}),422);
  await api.put(heroPath,{name:"Test Partner",version:1});
  const duty="/demo"+heroPath+"/duty";
  const count=async()=> (await read("/stats/home/heroes",scope)).active;
  const active=await count();
  await patch(duty,{online:true,version:2});
  check(await count()===active+1,"duty reflects on Home");
  check((await read("/heroes",{search:"Test Partner",dutyStatus:"ONLINE",hubId:1})).total===1,"hero filters");
  await patch(duty,{online:false,version:3});
  await patch(heroPath+"/toggle",{version:4});
  check(!(await read(heroPath)).isActive,"hero deactivated");
  await patch(heroPath+"/toggle",{version:5});
  await patch(duty,{online:true,version:6});
  const create={customerId:c.id,cityId:1,items:[{serviceId:4}],scheduledDate:tomorrow,scheduledFromTime:"11:00"};
  await reject(post("/bookings",{...create,scheduledDate:shift(today,-1)}),422);
  const job=await post("/bookings",create);
  const path="/bookings/"+job.id;
  const after=await summary();
  check(after.counts.total===before.counts.total+1 && after.money.total===before.money.total+3699,"Home booking and value");
  const linked=await read("/bookings",{dateBasis:"BOOKED",dateFrom:today,dateTo:today,region:"home",hubId:1,status:"PENDING_ANY"});
  check(linked.total===after.counts.pending,"Home drill down");
  check((await read("/bookings",{search:"Demo Neha",dateFrom:tomorrow,dateTo:tomorrow})).total===1,"booking filters");
  const page1=await read("/bookings",{page:1,limit:3,orderBy:"SCHEDULED_ASC"});
  const page2=await read("/bookings",{page:2,limit:3,orderBy:"SCHEDULED_ASC"});
  check(page1.totalPages===167 && page1.bookings[2].scheduledDate<=page2.bookings[0].scheduledDate && page1.bookings[2].id!==page2.bookings[0].id,"sort and pagination");
  await reject(read("/bookings",{limit:0}),422);
  const results=await Promise.allSettled(["A","B"].map(adminNotes=>api.put(path,{version:1,adminNotes})));
  check(results.filter(v=>v.status==="fulfilled").length===1,"concurrent edit");
  await patch(path+"/reschedule",{scheduledDate:tomorrow,scheduledFromTime:"12:00",version:2});
  await patch(path+"/status",{status:"ON_HOLD",message:"Waiting",version:3});
  await patch(path+"/status",{status:"PENDING_ASSIGNMENT",message:"Ready",version:4});
  const candidates=(await read(path+"/eligible-heroes")).heroes.filter(h=>h.id!==hero.id);
  const first=candidates[0].id,lead=candidates[1].id;
  await patch(path+"/assign",{heroId:first,version:5});
  await patch(path+"/assign",{heroId:lead,version:6});
  check(!(await read("/heroes/"+first+"/work")).bookings.some(b=>b.id===job.id),"previous lead released");
  await reject(patch(path+"/work-status",{status:"ASSIGNED",reason:"Invalid",teamHeroIds:[lead]}),422);
  await patch(path+"/work-status",{status:"ASSIGNED",reason:"Support",teamHeroIds:[hero.id],version:7});
  const busy=await post("/bookings",{...create,scheduledFromTime:"12:00"});
  await reject(patch("/bookings/"+busy.id+"/assign",{heroId:hero.id}),422);
  await patch("/bookings/"+busy.id+"/cancel",{reason:"Request withdrawn"});
  await reject(post("/bookings/"+busy.id+"/reopen",{...create,reason:""}),422);
  const opened=await post("/bookings/"+busy.id+"/reopen",{scheduledDate:tomorrow,scheduledFromTime:"13:00",reason:"Returned"});
  check(opened.status==="PENDING_ASSIGNMENT" && !opened.assignedHero,"reopen");
  const cash=async()=> (await read("/cash-collection/pending",scope)).totalPending;
  const startCash=await cash();
  for(const status of ["ACCEPTED","ON_THE_WAY","ARRIVED","IN_PROGRESS","COMPLETED"]){
    await patch(path+"/work-status",{status,reason:"Office update"});
    if(status==="IN_PROGRESS") await reject(patch(path+"/cancel",{reason:"Started"}),409);
  }
  await reject(patch(path+"/cancel",{reason:"Closed"}),409);
  const payment={bookingId:job.id,amount:500,method:"CASH",status:"PAID"};
  await post("/payments",payment);
  check((await read(path)).paymentStatus==="PARTIALLY_PAID","installment");
  check(await cash()===startCash+500,"cash balance");
  await reject(post("/payments",{...payment,amount:3200}),409);
  await post("/payments",{...payment,amount:3199,method:"UPI"});
  check((await read(path)).paymentStatus==="PAID","settled");
  const pdf=await api.get(path+"/invoice.pdf",{responseType:"blob"});
  check(pdf.data.type==="application/pdf" && (await pdf.data.text()).includes(job.bookingNo),"invoice");
  const history=await read("/bookings",{customerId:c.id});
  check(history.total===2 && history.bookings.find(b=>b.id===job.id).status==="COMPLETED","customer history");
  const partner=await read(heroPath+"/work");
  check(partner.bookings[0].role==="PARTNER" && partner.stats.completedRevenue===1849.5,"partner share");
  check((await read("/stats/home/hero-leaderboard",scope)).some(row=>row.hero.id===hero.id && row.achieved===1849.5),"leaderboard");
  const hold=await post("/bookings",{...create,paymentMethod:"ONLINE"});
  await reject(patch("/bookings/"+hold.id+"/assign",{heroId:first}),409);
  await post("/payments",{...payment,bookingId:hold.id,method:"UPI",amount:3699});
  check((await read("/bookings/"+hold.id)).status==="PENDING_ASSIGNMENT","online hold");
  check(new Set(sent).size===10,"event coverage "+[...new Set(sent)]);
  await login(3);
  await reject(post("/payments",payment),403);
  await reject(patch("/bookings/"+hold.id+"/assign",{heroId:first}),403);
  await reject(patch(path+"/work-status",{status:"COMPLETED",reason:"Denied"}),403);
  await login(5);
  await reject(read(heroPath),404);
  await reject(read("/customers/"+c.id),404);
  await reject(post("/customers",{...customer,phone:"0009000011"}),403);
  check((await read("/stats/home/bookings",scope)).counts.total===0,"scope widening");
  await login(4);
  for(const path of ["/customers","/heroes","/bookings","/stats/home/bookings"]) await reject(read(path),403);
  await login(1);
  return {path,heroPath,customerId:c.id,lead};
}

export async function persistence({path,heroPath,customerId,lead}){
  const {api}=window.lab;
  const read=async path=>(await api.get(path)).data.data;
  const job=await read(path);
  if(job.paymentStatus!=="PAID" || job.assignedHeroId!==lead || job.status!=="COMPLETED" || job.statusHistory.length!==15 ||
    (await read(heroPath+"/work")).stats.completed!==1 || (await read("/customers/"+customerId))._count.bookings!==3) throw Error("Cross-module reload");
}

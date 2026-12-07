(() => {
  "use strict";
  const API_URL = "https://script.google.com/macros/s/AKfycbxSXG1RVhQYMCFbKREmOlVHzxAgDe01XtoxzgYrQ-CaOnjHLrE4td18Gc5MtgrmBIC4/exec";
  // Existing 4-hour catalog service is used only as a calendar-duration proxy.
  // The actual transfer price and details are included in the booking note.
  const SERVICE_IDS = ["detailed-interior"];
  const CAR_TYPE_ID = "middle";
  const BOOKING_TYPE = "car";
  const DURATION_LABEL = "4 hours";
  const prices = {1:2500, 2:2500, 3:3000, 4:4000};

  const form = document.getElementById("transfer-form");
  const calendar = document.getElementById("calendar");
  const dateInput = document.getElementById("booking-date");
  const timeSelect = document.getElementById("booking-time");
  const passengerSelect = document.getElementById("passengers");
  const luggageSelect = document.getElementById("luggage");
  const status = document.getElementById("form-status");
  const submitButton = document.getElementById("submit-button");
  const pickupCityInput = document.getElementById("pickup-city");
  const monthNames = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const weekdays = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  let currentMonth = new Date();
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
  let availableDates = new Set();
  let combinationsByDate = {};
  let monthCache = new Map();
  let requestNo = 0;

  const money = n => `${Number(n).toLocaleString("en-US")} CZK`;
  const localDate = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;

  function maxLuggage() { return Number(passengerSelect.value) === 4 ? 4 : 3; }
  function updatePrice() {
    const passengers = Number(passengerSelect.value);
    const max = maxLuggage();
    const previous = Number(luggageSelect.value);
    luggageSelect.replaceChildren();
    for (let n=0; n<=max; n++) {
      const opt=document.createElement("option"); opt.value=String(n);
      opt.textContent=String(n); luggageSelect.appendChild(opt);
    }
    luggageSelect.value=String(Math.min(previous,max));
    document.getElementById("luggage-hint").textContent=`Maximum ${max} large suitcases for this passenger group.`;
    const price=prices[passengers];
    document.getElementById("price-value").textContent=money(price);
    document.getElementById("summary-price").textContent=money(price);
    document.getElementById("summary-passengers").textContent=String(passengers);
    document.getElementById("summary-luggage").textContent=luggageSelect.value;
  }
  passengerSelect.addEventListener("change",updatePrice);
  luggageSelect.addEventListener("change",()=>document.getElementById("summary-luggage").textContent=luggageSelect.value);

  function updatePickupRoute() {
    const city = pickupCityInput.value.trim() || "Your pickup location";
    const address = form.elements.address.value.trim();
    const routeLabel = address ? `${city} — ${address}` : city;
    document.getElementById("hero-pickup-city").textContent = city;
    document.getElementById("route-pickup-city").textContent = city;
    document.getElementById("summary-route").textContent = `${routeLabel} → Prague Airport`;
  }
  pickupCityInput.addEventListener("input", updatePickupRoute);
  form.elements.address.addEventListener("input", updatePickupRoute);

  function resetTimes(message="Please select a date first") {
    timeSelect.replaceChildren();
    const opt=document.createElement("option"); opt.value=""; opt.textContent=message;
    timeSelect.appendChild(opt); timeSelect.disabled=true;
  }
  function renderCalendar() {
    calendar.replaceChildren();
    const header=document.createElement("div"); header.className="calendar-header";
    const prev=document.createElement("button"); prev.type="button"; prev.className="month-nav"; prev.textContent="‹"; prev.setAttribute("aria-label","Previous month");
    const title=document.createElement("strong"); title.textContent=`${monthNames[currentMonth.getMonth()]} ${currentMonth.getFullYear()}`;
    const next=document.createElement("button"); next.type="button"; next.className="month-nav"; next.textContent="›"; next.setAttribute("aria-label","Next month");
    prev.disabled = currentMonth <= new Date(new Date().getFullYear(),new Date().getMonth(),1);
    prev.addEventListener("click",()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()-1,1);loadMonth();});
    next.addEventListener("click",()=>{currentMonth=new Date(currentMonth.getFullYear(),currentMonth.getMonth()+1,1);loadMonth();});
    header.append(prev,title,next); calendar.appendChild(header);
    const grid=document.createElement("div"); grid.className="calendar-grid";
    weekdays.forEach(w=>{const el=document.createElement("div");el.className="weekday";el.textContent=w;grid.appendChild(el);});
    const y=currentMonth.getFullYear(), m=currentMonth.getMonth();
    const offset=(new Date(y,m,1).getDay()+6)%7;
    for(let i=0;i<offset;i++){const blank=document.createElement("div");grid.appendChild(blank);}
    const today=new Date();today.setHours(0,0,0,0);
    for(let day=1;day<=new Date(y,m+1,0).getDate();day++){
      const d=new Date(y,m,day), ds=localDate(d), btn=document.createElement("button");
      btn.type="button";btn.className="day";btn.textContent=String(day);
      const isAvailable=availableDates.has(ds);
      if(!isAvailable||d<today){btn.disabled=true;}
      else {btn.classList.add("available");if(dateInput.value===ds)btn.classList.add("selected");btn.addEventListener("click",()=>selectDate(ds));}
      grid.appendChild(btn);
    }
    calendar.appendChild(grid);
  }
  function selectDate(ds) {
    dateInput.value=ds; renderCalendar();
    const combos=combinationsByDate[ds]||[];
    const exact=combos.find(c=>Array.isArray(c.serviceIds)&&[...c.serviceIds].sort().join(",")===SERVICE_IDS.slice().sort().join(","));
    if(!exact||!Array.isArray(exact.slots)||!exact.slots.length){resetTimes("No available departure times");return;}
    timeSelect.replaceChildren();
    const first=document.createElement("option");first.value="";first.textContent="Choose departure time";timeSelect.appendChild(first);
    exact.slots.forEach(slot=>{const o=document.createElement("option");o.value=slot.start;o.textContent=`${slot.start} – ${slot.end}`;timeSelect.appendChild(o);});
    timeSelect.disabled=false;
  }
  async function loadMonth() {
    const myRequest=++requestNo;
    const month=`${currentMonth.getFullYear()}-${String(currentMonth.getMonth()+1).padStart(2,"0")}`;
    const key=`${month}|${BOOKING_TYPE}|${CAR_TYPE_ID}|${SERVICE_IDS.join(",")}`;
    calendar.classList.add("is-loading");
    const cached=monthCache.get(key);
    try {
      let data=cached;
      if(!data){
        const params=new URLSearchParams({
          action:"month",month,serviceIds:JSON.stringify(SERVICE_IDS),carTypeId:CAR_TYPE_ID,
          bookingType:BOOKING_TYPE,serviceQuantities:JSON.stringify({"detailed-interior":1})
        });
        const response=await fetch(`${API_URL}?${params.toString()}`);
        if(!response.ok)throw new Error("Could not load available dates.");
        const result=await response.json();
        if(!result.success)throw new Error(result.error||"Calendar error.");
        data=result.data;monthCache.set(key,data);
      }
      if(myRequest!==requestNo)return;
      availableDates=new Set(data.dates||[]);
      combinationsByDate=data.combinationsByDate||{};
      if(dateInput.value&&!availableDates.has(dateInput.value)){dateInput.value="";resetTimes();}
      renderCalendar();
      if(dateInput.value)selectDate(dateInput.value);
    } catch(err) {
      if(myRequest!==requestNo)return;
      calendar.replaceChildren();
      const p=document.createElement("p");p.className="calendar-message";p.textContent=err.message||"Calendar could not be loaded.";
      calendar.appendChild(p);resetTimes("Calendar unavailable");
    } finally { if(myRequest===requestNo)calendar.classList.remove("is-loading"); }
  }

  form.addEventListener("submit",async ev=>{
    ev.preventDefault();status.className="status";status.textContent="";
    const fd=new FormData(form);
    const name=String(fd.get("name")||"").trim(), phone=String(fd.get("phone")||"").trim();
    const email=String(fd.get("email")||"").trim(), date=dateInput.value, time=timeSelect.value;
    const pickupCity=String(fd.get("city")||"").trim();
    const pickupAddress=String(fd.get("address")||"").trim();
    const pickupRoute=pickupAddress ? `${pickupCity} — ${pickupAddress}` : pickupCity;
    const passengers=Number(passengerSelect.value), luggage=Number(luggageSelect.value), price=prices[passengers];
    if(!name||!phone){showStatus("Please enter your name and phone number.","error");return;}
    if(!pickupCity){showStatus("Please enter your pickup city.","error");return;}
    if(!date||!time){showStatus("Please select an available date and departure time.","error");return;}
    if(luggage>maxLuggage()){showStatus("The selected number of suitcases exceeds the limit.","error");return;}
    const userMessage=String(fd.get("message")||"").trim();
    const note=[
      "PRIVATE AIRPORT TRANSFER",
      `Route: ${pickupRoute} → Prague Airport (PRG)`,
      `Passengers: ${passengers}`,
      `Large suitcases: ${luggage}`,
      `Fixed transfer price: ${price} CZK`,
      `Reserved calendar duration: ${DURATION_LABEL}`,
      userMessage ? `Additional information: ${userMessage}` : ""
    ].filter(Boolean).join(" | ");
    const payload={
      name,phone,email,vehicle:"Transfer to Airport",note,date,time,
      serviceIds:SERVICE_IDS,
      serviceQuantities:{"detailed-interior":1},
      bookingType:BOOKING_TYPE,carTypeId:CAR_TYPE_ID,
      address:pickupAddress || pickupCity,
      city:pickupCity,
      addressExtra:String(fd.get("addressExtra")||"").trim()
    };
    submitButton.disabled=true;submitButton.textContent="Sending request…";
    try{
      const response=await fetch(API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(payload)});
      if(!response.ok)throw new Error("Request failed. Please try again.");
      const result=await response.json();
      if(!result.success)throw new Error(result.error||"The booking request could not be sent.");
      showStatus("Your transfer request has been sent. We will contact you to confirm the details.","success");
      form.reset();dateInput.value="";resetTimes();updatePrice();updatePickupRoute();
      monthCache.clear();loadMonth();
    }catch(err){showStatus(err.message||"Something went wrong. Please contact us by phone.","error");}
    finally{submitButton.disabled=false;submitButton.textContent="Request transfer";}
  });
  function showStatus(message,type){status.textContent=message;status.className=`status ${type}`;}
  updatePrice();updatePickupRoute();resetTimes();loadMonth();
})();
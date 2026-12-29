(() => {
  "use strict";
  const loc = window.RamjicartLocation;
  const byId = id => document.getElementById(id);
  const checkout = byId("deliveryAddress");
  const trigger = byId("homepageLocationButton");
  const slots = ["Home","Office","Other"];
  const storageKey = "rc:places:1";
  function book() {
    try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
    catch { return {}; }
  }
  const dialog = document.createElement("dialog");
  dialog.id = "homepageLocationDialog";
  dialog.className = "rc-pin";
  dialog.setAttribute("aria-labelledby","pinHeading");
  dialog.innerHTML = `
    <div class="rc-pin-head"><h2 id="pinHeading">Choose location</h2><button data-x aria-label="Close">×</button></div>
    <div data-choices>
      <p data-active></p>
      <button data-gps>Use my current location</button>
      <button data-pick>Choose on map</button>
      <div data-list></div>
      <button data-new>＋ Add a saved address</button>
    </div>
    <div data-editor hidden>
      <button data-back>← Back</button>
      <p>Tap your building or drag the map under the pin.</p>
    <div class="rc-map-wrap"><div data-map></div><span aria-hidden="true"></span></div>

    <details><summary>Have coordinates from a shared map?</summary>
      <label>Latitude, longitude<input data-pair placeholder="26.850000, 82.730000"></label>
      <button data-go>Show on map</button>
    </details>

    <label data-address>House, street or village
      <textarea maxlength="2000" rows="2" placeholder="Required for delivery"></textarea>
    </label>
    <label>Remember this address on this browser
      <select><option value="">Use once</option><option>Home</option><option>Office</option><option>Other</option></select>
    </label>
    <button data-use>Confirm location</button>
    </div>
    <p role="status"></p>`;
  document.body.append(dialog);
  const find = q => dialog.querySelector(q);
  const address = find("textarea"), slot = find("select"), note = find("[role=status]");
  const use = find("[data-use]"), gps = find("[data-gps]");
  const choices=find("[data-choices]"), editor=find("[data-editor]");
  let map, selected, revision = 0, current;
  function showAddress() {
    find("[data-address]").hidden = !slot.value;
  }
  slot.onchange=showAddress;
  const coords = p => [p.latitude,p.longitude];
  function report() {
    const c = map.getCenter();
    if (editor.hidden) return;
    use.disabled = !selected || map.getZoom() < 15 || gps.disabled;
    if (!selected) note.textContent = "Choose a spot on the map or use GPS.";
    else if (map.getZoom() < 15) note.textContent = "Zoom in to confirm the exact spot.";
    else if (current && c.distanceTo(current) > 1000)
      note.textContent = "This pin is " + (c.distanceTo(current)/1000).toFixed(1) + " km from your GPS. Confirm only if intended.";
    else note.textContent = "";
  }
  function initMap() {
    if (map) return;
    map = L.map(find("[data-map]"), {worldCopyJump:true,zoomAnimation:false,attributionControl:true});
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom:19,referrerPolicy:"strict-origin-when-cross-origin",
      attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
    }).on("tileerror", () => { if (!editor.hidden) note.textContent = "Map unavailable. Check your connection or use GPS."; }).addTo(map);
    map.on("dragstart", () => { selected=true; revision++; });
    map.on("click", e => { revision++; selected=true; map.setView(e.latlng,Math.max(17,map.getZoom()),{animate:false}); report(); });
    map.on("moveend zoomend", report);
  }
  function choose(p, name="") {
    revision++;
    gps.disabled = false;
    selected = !!p;
    if (!window.L) { note.textContent="Map unavailable. Use GPS or a saved address."; return; }
    choices.hidden=true;
    editor.hidden=false;
    find("#pinHeading").textContent="Confirm pin";
    initMap();
    map.invalidateSize({pan:false});
    dialog.scrollTop=0;
    slot.value = name;
    showAddress();
    address.value = p?.address || "";
    find("details").open=false;
    find("[data-pair]").value="";
    map.setView(p ? coords(p) : [26.85,82.73], p ? 17 : 10, {animate:false});
    report();
  }
  function renderList() {
    const list = find("[data-list]");
    list.replaceChildren();
    const saved = book();
    if (slots.some(name=>saved[name])) {
      const heading=document.createElement("h3");
      heading.textContent="Saved addresses";
      list.append(heading);
    }
    for (const name of slots) {
      if (!saved[name]) continue;
      const row = document.createElement("div");
      const edit = document.createElement("button"), del = document.createElement("button");
      edit.textContent = name + " · " + (saved[name].address || "Saved pin");
      edit.onclick = () => apply({...saved[name],label:name});
      const change=document.createElement("button");
      change.textContent="Edit";
      change.setAttribute("aria-label","Edit "+name);
      change.onclick=()=>choose(saved[name],name);
      del.textContent = "Delete";
      del.setAttribute("aria-label","Delete "+name);
      del.onclick = () => {
        if (!confirm("Delete "+name+" from this browser?")) return;
        const entries = book();
        delete entries[name];
        localStorage.setItem(storageKey,JSON.stringify(entries));
        if (loc.get()?.label === name) {
          loc.clear();
          if (checkout) fill(null);
          else { location.reload(); return; }
        }
        menu();
      };
      row.append(edit,change,del);
      list.append(row);
    }
  }
  function menu() {
    revision++;
    gps.disabled=false;
    choices.hidden=false;
    editor.hidden=true;
    find("#pinHeading").textContent="Choose location";
    note.textContent="";
    const p=loc.get();
    find("[data-active]").textContent=p ? "Selected · "+p.label : "Find shops within 5 km of your pin.";
    renderList();
    dialog.scrollTop=0;
  }
  function open() {
    if (dialog.open) return;
    current=null;
    menu();
    dialog.showModal();
  }
  find("[data-back]").onclick=menu;
  find("[data-pick]").onclick=()=>{
    const p=loc.get();
    choose(p);
    if (checkout) address.value=checkout.value;
  };
  find("[data-new]").onclick=()=>{
    const entries=book();
    choose(loc.get(),slots.find(n=>!entries[n]) || "");
    address.value="";
    if (!slot.value) note.textContent="Choose Home, Office or Other to replace a saved address.";
  };
  find("[data-x]").onclick = () => dialog.close();
  dialog.onclose = () => { revision++; gps.disabled=false; };
  find("[data-go]").onclick = () => {
    const pair=find("[data-pair]").value.trim().split(",");
    if (pair.length!==2 || pair.some(x=>!x.trim() || !Number.isFinite(Number(x)))
        || Math.abs(+pair[0])>85 || Math.abs(+pair[1])>180) {
      note.textContent="Enter valid latitude and longitude separated by a comma.";
      return;
    }
    revision++;
    selected=true;
    map.setView(pair.map(Number),17,{animate:false});
    report();
  };
  gps.onclick = async () => {
    const ticket=++revision;
    gps.disabled=true;
    note.textContent="Finding your location…";
    try {
      const {coords:c}=await RamjicartMaps.getCurrentPosition({enableHighAccuracy:true,timeout:12000,maximumAge:0});
      if (ticket!==revision || !dialog.open || !editor.hidden) return;
      current=[c.latitude,c.longitude];
      const p={latitude:c.latitude,longitude:c.longitude,label:"GPS location",address:""};
      if (!Number.isFinite(c.accuracy) || c.accuracy>100) {
        choose(p);
        if (!editor.hidden) note.textContent="GPS is approximate. Check the pin before confirming.";
      } else {
        if (checkout && !loc.get()) p.address=checkout.value.trim();
        apply(p);
      }
    } catch {
      if(ticket===revision) note.textContent="GPS unavailable. Allow location access or choose on map.";
    } finally { if(ticket===revision) gps.disabled=false; }
  };
  function fill(p) {
    if (!checkout) return;
    checkout.value=p?.address || "";
    byId("deliveryLatitude").value=p?.latitude ?? "";
    byId("deliveryLongitude").value=p?.longitude ?? "";
    byId("deliveryLocationMessage").textContent=p ? p.label+" · Check the address before confirming." : "Select your delivery pin.";
    byId("pinReviewed").checked=false;
    byId("pinReviewed").disabled=!p;
    byId("captureDeliveryLocationButton").textContent=p ? "Review or change pin" : "Select delivery location";
  }
  let displayedPin;
  function label(p) {
    displayedPin=JSON.stringify(p);
    const text=p?.label || "Set location";
    if(trigger?.querySelector(".location-label")) trigger.querySelector(".location-label").textContent=text;
    if(byId("bastiLocation")) byId("bastiLocation").textContent=text;
    if(byId("user-location")) byId("user-location").textContent=text;
  }
  use.onclick = () => {
    report();
    if(use.disabled) return;
    const name=slot.value, entries=book();
    if (name && !address.value.trim()) { address.focus(); note.textContent="Enter your delivery address."; return; }

    const c=map.getCenter().wrap();
    const p={latitude:+c.lat.toFixed(6),longitude:+c.lng.toFixed(6),label:name || "Map pin",
      address:name ? address.value.trim() : ""};
    const last=loc.get();
    if (checkout && !name && last && c.distanceTo(coords(last))<50)
      p.address=checkout.value.trim();
    const old=entries[name];
    const changed=old && (old.address!==p.address || old.latitude!==p.latitude || old.longitude!==p.longitude);
    if (changed && !confirm("Update saved "+name+" address and pin?")) return;
    if (current && c.distanceTo(current)>1000 && !confirm("Your delivery pin is "+(c.distanceTo(current)/1000).toFixed(1)+" km from your current location. Deliver there?")) return;
    try {
      if (name) { entries[name]=p; localStorage.setItem(storageKey,JSON.stringify(entries)); }
    } catch { note.textContent="Could not save this address on your browser."; return; }
    apply(p);
  };
  function apply(p) {
    revision++;
    gps.disabled=false;
    try {
      const saved=loc.save(p);
      fill(saved);
      label(saved);
      dialog.close();
      if (checkout && !checkout.value.trim()) checkout.focus();
      document.dispatchEvent(new CustomEvent("ramjicart:location-changed",{detail:saved}));
    } catch { note.textContent="Could not save. Enable browser storage and try again."; }
  };
  window.RamjicartCustomerLocation=Object.freeze({open,get:loc.get});
  if(trigger && !checkout) { trigger.hidden=false; trigger.addEventListener("click",open); }
  const saved=loc.get();
  label(saved);
  // A cached shop list can outlive a pin change made on another page.
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    const active=loc.get();
    if (JSON.stringify(active)===displayedPin) return;
    if (dialog.open) dialog.close();
    label(active);
    if (checkout) fill(active);
    else if (!active) location.reload();
    else {
      document.dispatchEvent(new CustomEvent("ramjicart:location-changed",{detail:active}));
      document.dispatchEvent(new CustomEvent("ramjicart:location-saved"));
    }
  });
  if(checkout) {
    fill(saved);
    byId("captureDeliveryLocationButton").onclick=open;
    checkout.oninput=()=>{byId("pinReviewed").checked=false;};
    byId("pinReviewed").parentElement.onclick=e=>{
      if (byId("pinReviewed").disabled) { e.preventDefault(); open(); }
    };
  } else if ((!saved && byId("restaurants")) || location.hash==="#choose-location") open();
})();
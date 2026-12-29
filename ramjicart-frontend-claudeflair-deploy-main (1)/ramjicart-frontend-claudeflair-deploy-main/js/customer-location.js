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
    <div class="rc-pin-head"><h2 id="pinHeading">Delivery location</h2><button data-x aria-label="Close">×</button></div>
    <div data-list></div>
    <button data-gps>Use my current location</button>
    <p>Drag the map or tap a spot to place the pin. Zoom in to your building.</p>
    <div class="rc-map-wrap"><div data-map></div><span aria-hidden="true"></span></div>
    <div data-point></div>
    <details><summary>Have coordinates from a shared map?</summary>
      <label>Latitude, longitude<input data-pair placeholder="26.850000, 82.730000"></label>
      <button data-go>Show on map</button>
    </details>
    <p role="status"></p>
    <label>House, street or village · optional landmark
      <textarea maxlength="2000" rows="2" placeholder="Required for delivery"></textarea>
    </label>
    <label>Remember this address on this browser
      <select><option value="">Use once</option><option>Home</option><option>Office</option><option>Other</option></select>
    </label>
    <button data-use>Confirm location</button>`;
  document.body.append(dialog);
  const find = q => dialog.querySelector(q);
  const address = find("textarea"), slot = find("select"), note = find("[role=status]");
  const use = find("[data-use]"), gps = find("[data-gps]");
  let map, selected, revision = 0, current, editing;
  const coords = p => [p.latitude,p.longitude];
  function report() {
    const c = map.getCenter();
    find("[data-point]").textContent = c.lat.toFixed(6) + ", " + c.lng.toFixed(6);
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
    }).on("tileerror", () => { note.textContent = "Map unavailable. Check your connection or use GPS."; }).addTo(map);
    map.on("dragstart", () => { selected=true; revision++; });
    map.on("click", e => { revision++; selected=true; map.setView(e.latlng,map.getZoom(),{animate:false}); report(); });
    map.on("moveend zoomend", report);
  }
  function choose(p, name="") {
    revision++;
    gps.disabled = false;
    selected = !!p;
    editing = name;
    slot.value = name;
    address.value = p?.address || "";
    map.setView(p ? coords(p) : [26.85,82.73], p ? 17 : 10, {animate:false});
    report();
  }
  function renderList() {
    const list = find("[data-list]");
    list.replaceChildren();
    const saved = book();
    for (const name of slots) {
      if (!saved[name]) continue;
      const row = document.createElement("div");
      const edit = document.createElement("button"), del = document.createElement("button");
      edit.textContent = name + " · " + (saved[name].address || "Saved pin");
      edit.onclick = () => choose(saved[name],name);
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
        if (editing===name) choose(null);
        renderList();
      };
      row.append(edit,del);
      list.append(row);
    }
  }
  function open() {
    if (dialog.open) return;
    dialog.showModal();
    dialog.scrollTop=0;
    find("details").open=false;
    find("[data-pair]").value="";
    initMap();
    map.invalidateSize();
    renderList();
    const p = loc.get();
    current=null;
    choose(p, slots.includes(p?.label) ? p.label : "");
    if (checkout) address.value=checkout.value;
    navigator.permissions?.query({name:"geolocation"}).then(result => {
      if (result.state==="granted" && dialog.open)
        navigator.geolocation?.getCurrentPosition(pos => {
          if (dialog.open) { current=[pos.coords.latitude,pos.coords.longitude]; report(); }
        },()=>{}, {maximumAge:60000,timeout:7000});
    }).catch(()=>{});
  }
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
    gps.disabled=use.disabled=true;
    note.textContent="Finding your location…";
    try {
      const pos=await RamjicartMaps.getCurrentPosition({enableHighAccuracy:true,timeout:12000,maximumAge:15000});
      if (ticket!==revision || !dialog.open) return;
      current=[pos.coords.latitude,pos.coords.longitude];
      selected=true;
      map.setView(current,17,{animate:false});
      gps.disabled=false;
      report();
      if(pos.coords.accuracy>100) note.textContent="GPS accuracy is low. Check and adjust the pin.";
    } catch {
      if(ticket===revision) { gps.disabled=false; report(); note.textContent="GPS unavailable. Drag the map to your address."; }
    } finally { if (gps.disabled && ticket!==revision) { gps.disabled=false; report(); } }
  };
  function fill(p) {
    if (!checkout) return;
    checkout.value=p?.address || "";
    byId("deliveryLatitude").value=p?.latitude ?? "";
    byId("deliveryLongitude").value=p?.longitude ?? "";
    byId("deliveryLocationMessage").textContent=p ? p.label+" · "+coords(p).join(", ") : "Select your delivery pin.";
    byId("pinReviewed").checked=false;
    byId("pinReviewed").disabled=!dialog.open || !p;
  }
  function label(p) {
    const text=p?.label || "Set location";
    if(trigger?.querySelector(".location-label")) trigger.querySelector(".location-label").textContent=text;
    if(byId("user-location")) byId("user-location").textContent=text;
  }
  use.onclick = () => {
    report();
    if(use.disabled) return;
    const name=slot.value, entries=book();
    if ((checkout || name) && !address.value.trim()) { address.focus(); note.textContent="Enter your delivery address."; return; }

    const c=map.getCenter().wrap();
    const p={latitude:+c.lat.toFixed(6),longitude:+c.lng.toFixed(6),label:name || "Selected pin",address:address.value.trim()};
    const old=entries[name];
    const changed=old && (old.address!==p.address || old.latitude!==p.latitude || old.longitude!==p.longitude);
    if (changed && !confirm("Update saved "+name+" address and pin?")) return;
    if (current && c.distanceTo(current)>1000 && !confirm("Your delivery pin is "+(c.distanceTo(current)/1000).toFixed(1)+" km from your current location. Deliver there?")) return;
    try {
      if (name) { entries[name]=p; localStorage.setItem(storageKey,JSON.stringify(entries)); }
      const saved=loc.save(p);
      fill(saved);
      label(saved);
      dialog.close();
      document.dispatchEvent(new CustomEvent("ramjicart:location-changed",{detail:saved}));
    } catch { note.textContent="Could not save. Enable browser storage and try again."; }
  };
  window.RamjicartCustomerLocation=Object.freeze({open,get:loc.get});
  if(trigger && !checkout) { trigger.hidden=false; trigger.addEventListener("click",open); }
  const saved=loc.get();
  label(saved);
  if(checkout) {
    fill(saved);
    byId("captureDeliveryLocationButton").onclick=open;
    checkout.oninput=()=>{byId("pinReviewed").checked=false;};
    byId("pinReviewed").parentElement.onclick=e=>{
      if (byId("pinReviewed").disabled) { e.preventDefault(); open(); }
    };
  } else if ((!saved && byId("restaurants")) || location.hash==="#choose-location") open();
})();
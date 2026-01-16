var websocket_connected = null;
var disconnected_by_remote = false;

function notification_status_update(status, message) {
    const wstatus = document.getElementById("websocket-status");

    wstatus.classList.remove("text-bg-success", "text-bg-warning", "text-bg-danger", "text-bg-info");
    wstatus.classList.add(`text-bg-${status}`);
    wstatus.innerHTML = message;
}

function live_heartbeat_update(data, xe) {
    for(let xk in xe) {
        xe[xk].innerHTML = data[xk];
    }

    const ctrl = document.getElementById("controler-status");
    ctrl.classList.remove("text-bg-info", "text-bg-success", "text-bg-danger");

    const now = new Date();
    if(now - data.lc > 1500) {
        ctrl.innerHTML = "Controler not responding";
        ctrl.classList.add("text-bg-danger");

    } else {
        ctrl.innerHTML = "Controler live";
        ctrl.classList.add("text-bg-success");
    }
}

const ledws = function () {
    const websocket = new WebSocket("ws://10.241.5.210:43578");

    const wstatus = document.getElementById("websocket-status");
    const heartbeat = {
        "fnw": document.querySelector("#heartbeat-fnw"),
        "v0": document.querySelector("#heartbeat-v0 .val"),
        "a0": document.querySelector("#heartbeat-a0 .val"),
        "v1": document.querySelector("#heartbeat-v1 .val"),
        "a1": document.querySelector("#heartbeat-a1 .val"),
        "v2": document.querySelector("#heartbeat-v2 .val"),
        "a2": document.querySelector("#heartbeat-a2 .val"),
        "coretemp": document.querySelector("#heartbeat-coretemp .val"),
        "montemp": document.querySelector("#heartbeat-montemp .val"),
        "pwtemp": document.querySelector("#heartbeat-pwtemp .val"),
        "cmptemp": document.querySelector("#heartbeat-cmptemp .val"),
    };

    // enable status info
    notification_status_update("info", "Loading session");

    websocket.addEventListener("open", (event) => {
        console.log(event);
        websocket_connected = true;
        notification_status_update("success", "Connection established with the server");
    });

    // forward onmessage to per-page custom handler
    websocket.addEventListener("message", (event) => {
        // console.log(event);
        const source = JSON.parse(event.data);
        if(source.type == "heartbeat") {
            return live_heartbeat_update(source.data, heartbeat);
        }

        console.log(source);
    });

    websocket.addEventListener("error", (event) => {
        console.log(event);
        notification_status_update("danger", "Connection error");
    });

    websocket.addEventListener("close", (event) => {
        console.log(event);
        websocket_connected = false;
        notification_status_update("danger", "Connection lost, trying to reconnect");
        // setTimeout(function() { ledws() }, 2000);
    });

    return websocket;
};

var master_preset = 0;
var master_mask = 255;

const updata = function() {
    return {
        "master": document.getElementById("channel-master").value,
        "speed": document.getElementById("channel-speed").value,
        "strobe": document.getElementById("channel-strobe").value,
        "blackout": document.getElementById("master-blackout").checked,
        "full": document.getElementById("master-full").checked,
        "preset": master_preset,
        "mask": master_mask,
    };
};

document.addEventListener("DOMContentLoaded", function(event) {
    const mainws = ledws();

    //
    // Main Controls
    //
    const channels_update = (event) => {
        mainws.send(JSON.stringify(updata()));
    };

    const preset_update = (event) => {
        master_preset = parseInt(event.target.dataset.target);
        channels_update(event);
    };

    const mask_update = (event) => {
        master_mask = parseInt(event.target.dataset.target);
        channels_update(event);
    };


    //
    // FIXME: Animations
    //
    const animdiv = document.getElementById("animation-buttons");
    for(var a = 0; a < 24; a++) {
        animdiv.innerHTML += `
            <button type="button" class="btn btn-primary m-1 preset-updater" data-target="${a}">${a}</button>
            ${a == 12 ? "<br>" : ""}
        `;
    }

    //
    // FIXME: Masks
    //
    const maskdiv = document.getElementById("masks-buttons");
    for(var a = 0; a < 24; a++) {
        maskdiv.innerHTML += `
            <button type="button" class="btn btn-secondary m-1 mask-updater" data-target="${a}">${a}</button>
            ${a == 12 ? "<br>" : ""}
        `;
    }

    maskdiv.innerHTML += `<button type="button" class="btn btn-warning m-1 mask-updater" data-target="255">X</button>`;

    //
    // Attach Events
    //
    document.querySelectorAll("input[type='range']").forEach((input) => {
        input.addEventListener("input", channels_update);
    });

    document.querySelectorAll("input[type='checkbox']").forEach((input) => {
        input.addEventListener("input", channels_update);
    });

    document.querySelectorAll(".preset-updater").forEach((input) => {
        input.addEventListener("click", preset_update);
    });

    document.querySelectorAll(".mask-updater").forEach((input) => {
        input.addEventListener("click", mask_update);
    });
});

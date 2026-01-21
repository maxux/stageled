var websocket_connected = null;
var disconnected_by_remote = false;

function notification_status_update(status, message) {
    const wstatus = document.getElementById("websocket-status");

    wstatus.classList.remove("text-bg-success", "text-bg-warning", "text-bg-danger", "text-bg-info");
    wstatus.classList.add(`text-bg-${status}`);
    wstatus.innerHTML = message;
}

const pwthreshold = {
    "v0": [11.8, 12.3],
    "a0": [1.0, 6.0],
    "v1": [11.8, 12.3],
    "a1": [1.0, 6.0],
    "v2": [11.8, 12.3],
    "a2": [1.0, 6.0],
    "coretemp": [10.0, 55.0],
    "montemp": [10.0, 55.0],
    "pwtemp": [10.0, 32.0],
    "cmptemp": [10.0, 32.0],
};

function live_heartbeat_update(data, xe) {
    for(let xk in xe) {
        const xxval = (xk == "fnw") ? data[xk].toLocaleString() : data[xk].toFixed(1);
        xe[xk].innerHTML = xxval;
        const pclist = xe[xk].parentElement.classList;

        pclist.remove("text-bg-warning", "text-bg-info", "text-bg-success", "text-bg-dark");

        if(pwthreshold[xk]) {
            if(parseFloat(data[xk]) < pwthreshold[xk][0]) {
                pclist.add("text-bg-info");

            } else if(parseFloat(data[xk]) > pwthreshold[xk][1]) {
                pclist.add("text-bg-warning");

            } else {
                pclist.add("text-bg-success");
            }
        }
    }

    const ctrl = document.getElementById("controler-status");
    ctrl.classList.remove("text-bg-info", "text-bg-success", "text-bg-danger");

    const now = new Date();
    if(now - data.lc > 1500) {
        ctrl.innerHTML = "Controler not responding";
        ctrl.classList.add("text-bg-danger");

    } else {
        ctrl.innerHTML = "Controller responding";
        ctrl.classList.add("text-bg-success");
    }
}


var rootdirtybtn = null;
var rootlistset = null;
var dirtybutlist = null;



const ledws = function () {
    const websocket = new WebSocket("ws://10.241.100.210:43578");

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
        // console.log(event);
        websocket_connected = true;
        notification_status_update("success", "Connection established with the server");
    });

    // forward onmessage to per-page custom handler
    websocket.addEventListener("message", (event) => {
        const source = JSON.parse(event.data);
        if(source.type == "heartbeat") {
            // console.log
            return live_heartbeat_update(source.data, heartbeat);
        }

        if(source.type == "heartbeat-backlog") {
            // console.log(source);
            return live_heartbeat_update(source.data, heartbeat);
        }

        if(source.type == "control-transfert" || source.type == "control-backlog") {
            // console.log(source);
            return rootdirtybtn(source.data);
        }

        if(source.type == "setlist") {
            // console.log(source);
            return dirtybutlist(source.data);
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
var frames_next = false;

const updata = function() {
    const dx = {
        "master": document.getElementById("channel-master").value,
        "speed": document.getElementById("channel-speed").value,
        "strobe": document.getElementById("channel-strobe").value,
        "blackout": document.getElementById("master-blackout").checked,
        "full": document.getElementById("master-full").checked,
        "manual-frames": document.getElementById("manual-frames").checked,
        "frames-next": frames_next,
        "preset": master_preset,
        "mask": master_mask,
    };

    frames_next = false;
    return {"type": "control", "data": dx};
};

document.addEventListener("DOMContentLoaded", function(event) {
    const mainws = ledws();
    xxrel = mainws;

    //
    // Main Controls
    //
    const channels_update = (element) => {
        var input = (element.target) ? element.target : element;
        const next = input.nextElementSibling;
        if(next && next.classList.contains("input-value")) {
            next.innerText = input.value;
        }

        mainws.send(JSON.stringify(updata()));
    };

    const preset_uix = (target) => {
        const active = document.getElementById("animation-buttons").querySelector(".xactive");
        if(active) {
            active.classList.remove("xactive", "text-bg-light");
            active.classList.add("btn-primary");
        }

        target.classList.add("xactive", "text-bg-light");
        target.classList.remove("btn-primary");
    };

    const preset_update = (event) => {
        master_preset = parseInt(event.target.dataset.target);
        preset_uix(event.target);
        channels_update(event);
    };

    const mask_uix = (target) => {
        const active = document.getElementById("masks-buttons").querySelector(".xactive");
        if(active) {
            active.classList.remove("xactive", "text-bg-light");
            active.classList.add("btn-secondary");
        }

        if(target && target.dataset.target != "255") {
            target.classList.add("xactive", "text-bg-light");
            target.classList.remove("btn-secondary");
        }
    };

    const mask_update = (event) => {
        master_mask = parseInt(event.target.dataset.target);
        mask_uix(event.target);
        channels_update(event);
    };

    //
    // List Builder
    //
    const butlist = (mapping) => {
        const prs = mapping.presets;
        const mks = mapping.masks;

        const animdiv = document.getElementById("animation-buttons");
        for(var a = 0; a < 24; a++) {
            const label = `${a + 1}. ${prs[a]}`;

            animdiv.innerHTML += `
                <button type="button" id="preset-${a}" class="btn btn-sm btn-primary m-1 preset-updater" data-target="${a}"${prs[a] == "" ? " disabled" : ""}>
                    ${label}
                </button>
            `;
        }

        const maskdiv = document.getElementById("masks-buttons");
        maskdiv.innerHTML = `<button type="button" id="mask-255" class="btn btn-warning m-1 mask-updater" data-target="255">X</button>`;

        for(var a = 0; a < 24; a++) {
            const label = `${a + 1}. ${mks[a]}`;

            maskdiv.innerHTML += `
                <button type="button" id="mask-${a}" class="btn btn-sm btn-secondary m-1 mask-updater" data-target="${a}"${mks[a] == "" ? " disabled" : ""}>
                    ${label}
                </button>
            `;
        }

        document.querySelectorAll(".preset-updater").forEach((input) => {
            input.addEventListener("click", preset_update);
        });

        document.querySelectorAll(".mask-updater").forEach((input) => {
            input.addEventListener("click", mask_update);
        });
    };

    // link with external scope
    dirtybutlist = butlist;
    const localtransfert = (data) => {
        if(!data)
            return;

        document.getElementById("channel-master").value = data["master"];
        document.getElementById("channel-speed").value = data["speed"];
        document.getElementById("channel-strobe").value = data["strobe"];
        document.getElementById("master-blackout").checked = data["backout"];
        document.getElementById("master-full").checked = data["full"];
        document.getElementById("manual-frames").checked = data["manual-frames"];

        master_preset = data["preset"];
        const mxbtn = document.getElementById(`preset-${master_preset}`);
        if(mxbtn) {
            preset_uix(mxbtn);
        }

        master_mask = data["mask"];
        const mkbtn = document.getElementById(`mask-${master_mask}`);
        if(mkbtn) {
            mask_uix(mkbtn);
        }
    };
    rootdirtybtn = localtransfert;

    const value_propagate = (target, value) => {
        target.value = value;
        channels_update(target);
    };

    document.querySelectorAll(".button-set-slider").forEach((btn) => {
        btn.addEventListener("click", (event) => {
            const dst = document.getElementById(event.target.dataset.slider);
            value_propagate(dst, parseInt(event.target.dataset.slideval));
        });
    });

    document.querySelectorAll(".button-push").forEach((btn) => {
        btn.addEventListener("pointerdown", (event) => {
            const dst = document.getElementById(event.target.dataset.slider);
            event.target.dataset.backup = dst.value;
            value_propagate(dst, 255);
        });

        btn.addEventListener("pointerup", (event) => {
            const dst = document.getElementById(event.target.dataset.slider);
            value_propagate(dst, parseInt(event.target.dataset.backup));
        });

    });

    //
    // Attach Events
    //
    document.querySelectorAll("input[type='range']").forEach((input) => {
        input.addEventListener("input", channels_update);
    });

    document.querySelectorAll("input[type='checkbox']").forEach((input) => {
        input.addEventListener("input", (event) => {
            if(event.target.checked) {
                if(event.target.nextElementSibling) {
                    event.target.nextElementSibling.classList.add("xactive");
                }

            } else {
                if(event.target.nextElementSibling) {
                    event.target.nextElementSibling.classList.remove("xactive");
                }
            }
            return channels_update(event);
        });
    });

    document.querySelector(".frames-next").addEventListener("click", (event) => {
        frames_next = true;
        channels_update(event);
    });
});

var xxrel;

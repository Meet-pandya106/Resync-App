const RPC = require("discord-rpc");

const clientId = "1532256739028897862";

RPC.register(clientId);

const rpc = new RPC.Client({
    transport: "ipc"
});

let isReady = false;

function setActivity(data = {}) {
    if (!isReady || !rpc) return;
    try {
        rpc.setActivity({
            details: data.details || "In Matrix",
            state: data.state || "Learning programming with Resync",
            largeImageKey: "large-image",
            largeImageText: "Resync",
            instance: false
        });
    } catch (err) {
        console.warn("[DISCORD RPC] Failed to update presence:", err.message);
    }
}

function startRPC() {

    rpc.on("ready", () => {
        isReady = true;
        setActivity({
            state: "Learning programming with Resync",
            details: "Workspace Active"
        });
        console.log("Discord RPC Ready");
    });

    rpc.login({ clientId }).catch((err) => {
        console.warn("[DISCORD RPC] Login failed:", err.message);
    });

}

module.exports = {
    startRPC,
    setActivity
};
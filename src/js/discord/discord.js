const RPC = require("discord-rpc");

const clientId = "1532256739028897862";

RPC.register(clientId);

const rpc = new RPC.Client({
    transport: "ipc"
});

function startRPC() {

    rpc.on("ready", () => {

        rpc.setActivity({

            state: "Learning programming with Resync",

            largeImageKey: "large-image",

            largeImageText: "Resync",

            instance: false

        });

        console.log("Discord RPC Ready");

    });

    rpc.login({ clientId }).catch(console.error);

}

module.exports = {
    startRPC
};
import websockets
import json
import asyncio
import struct
import time

class StageLEDWebUI:
    def __init__(self):
        # WebSockets clients
        self.webclients = set()

        # StageLED Feedback Notifier
        self.stageinfo = None
        self.feedbacklog = None

        # StageLED Remote Control
        self.stagectrl = None
        self.controlbacklog = None
        self.transfertbacklog = None

        self.backlog = None

        self.valpresets = None
        self.valmasks = None

        self.xtable = [
            ("live", 0),
            ("fbk", 0), ("fnw", 0), ("fps", 0),
            ("timeb", 0), ("timen", 0), ("ac", 0),
            ("coretemp", 100), ("montemp", 100),
            ("pwtemp", 100), ("cmptemp", 100),
            ("v0", 100), ("a0", 100),
            ("v1", 100), ("a1", 100),
            ("v2", 100), ("a2", 100),
            ("lc", 0)
        ]



    #
    # WebSocket
    #
    async def websocket_client(self, websocket):
        # Add the new client to the set of connected clients
        print("New websocket connection accepted")
        self.webclients.add(websocket)

        compiled = struct.Struct("<BBBBBBBBB")

        try:
            await websocket.send(json.dumps({"type": "heartbeat-backlog", "data": self.feedbacklog}))
            await websocket.send(json.dumps({"type": "control-backlog", "data": self.transfertbacklog}))
            await websocket.send(json.dumps({"type": "setlist", "data": {"presets": self.valpresets, "masks": self.valmasks}}))

            # Listen for messages from the client
            async for message in websocket:
                xreq = json.loads(message)
                if xreq["type"] != "control":
                    print(f"[-] unknown frame type: {xreq['type']}")
                    continue

                req = xreq["data"]
                # print(req)

                encoded = compiled.pack(
                    int(req["master"]), int(req["speed"]), int(req["strobe"]),
                    int(req["blackout"]), int(req["full"]),
                    int(req["manual-frames"]), int(req["frames-next"]),
                    int(req["preset"]), int(req["mask"])
                )

                if self.stagectrl:
                    self.stagectrl.write(encoded)

                self.ctrlbacklog = encoded

                # Broadcast the message to all other connected clients
                for client in self.webclients:
                    repack = json.dumps({"type": "control-transfert", "data": req})
                    if client != websocket:
                        await client.send(repack)

                self.transfertbacklog = req

        except websockets.exceptions.ConnectionClosed as error:
            print(error)

        finally:
            # Remove the client from the set of connected clients
            self.webclients.remove(websocket)

        return None

    #
    # Control Client
    #
    async def control_client(self, sockread, sockwrite):
        self.stagectrl = sockwrite

        if self.backlog:
            print("[+] control client: sending backlog")
            self.stagectrl.write(self.backlog)

        buflist = await sockread.read(1024 * 32)
        buflines = buflist.decode("utf-8").replace(".png", "").split("\n")
        if len(buflines) == 49: # 24 + 24 + last \n
            self.valpresets = buflines[0:24]
            self.valmasks = buflines[24:48]

        while not sockread.at_eof():
            print("[+] waiting data from stageled control unix")
            data = await sockread.read(128)

        print("[-] stageled control unix closed")
        self.stagectrl = None


    #
    # Feedback Client
    #
    async def feedback_client(self, sockread, sockwrite):
        compiled = struct.Struct("<QQQQQQHHHHHHHHHHHxxQ32s")
        lastsent = time.time()

        while not sockread.at_eof():
            # print("read buffer")
            data = await sockread.read(128)

            if(time.time() - lastsent < 0.6):
                continue

            parsed = {}
            unpk = compiled.unpack_from(data)
            # print(unpk)

            for kx in range(len(self.xtable)):
                xv = self.xtable[kx]
                parsed[xv[0]] = unpk[kx] / xv[1] if xv[1] else unpk[kx]

            parsed["addr"] = (unpk[-1].rstrip(b"\x00")).decode("utf-8")
            heartbeat = {"type": "heartbeat", "data": parsed}
            self.feedbacklog = heartbeat["data"]

            # broadcast to websockets
            for client in self.webclients:
                await client.send(json.dumps(heartbeat))

            lastsent = time.time()

        print("[-] feedback: closed")


    #
    # Main Listeners
    #
    async def main_websocket(self):
        print("[+] websocket: listening");
        async with websockets.serve(self.websocket_client, "0.0.0.0", 43578) as server:
            await server.serve_forever()

    async def main_feedback(self):
        print("[+] unix main unix socket: listening")
        server = await asyncio.start_unix_server(self.feedback_client, path="/tmp/stageled.sock")
        print(server)

    async def main_control(self):
        print("[+] unix remote socket: listening")
        server = await asyncio.start_unix_server(self.control_client, path="/tmp/stageled-remote.sock")
        print(server)


    #
    # Initializing
    #
    def run(self):
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

        loop.create_task(self.main_websocket())

        loop.create_task(self.main_feedback())
        loop.create_task(self.main_control())

        loop.run_forever()

if __name__ == "__main__":
    stageled = StageLEDWebUI()
    stageled.run()

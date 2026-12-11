import {createServer} from "./host.mjs";
import {fileURLToPath} from "node:url";
const port=Number(process.env.COPILOT_PORT||8787);
createServer(fileURLToPath(new URL("./demo.sqlite",import.meta.url))).listen(port,"127.0.0.1",()=>console.log("CredBridge http://127.0.0.1:"+port));

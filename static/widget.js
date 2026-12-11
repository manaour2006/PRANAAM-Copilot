import {transcribeSpeech} from "./whisper.mjs";
import { createOfflineRecognizer, voiceCommands } from "./speech.mjs";

const make = (tag, attrs = {}, text = "") => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  element.textContent = text;
  return element;
};

export function mountCopilot(root, {
  api = "/api/copilot",
  getInvoiceId = () => null,
  onState = () => {},
  speechLanguage = "en-IN",
  microphoneOptions = {},
  createLocalRecognizer = command => createOfflineRecognizer(command, command ? null : transcribeSpeech, microphoneOptions),
} = {}) {
  const widget = make("aside", { class: "cb-widget", "aria-label": "CredBridge Copilot" });
  const launcher = make("button", { type: "button", class: "cb-launch", "aria-expanded": "false" });
  launcher.append(make("span", { class: "cb-mark", "aria-hidden": "true" }), "Copilot");
  const panel = make("section", { class: "cb-panel", hidden: "" });
  const header = make("div", { class: "cb-header" });
  const speaker = make("button", { type: "button", "aria-pressed": "false" }, "Read aloud");
  const minimize = make("button", { type: "button", "aria-label": "Minimize Copilot" }, "−");
  header.append(make("span", { class: "cb-mark", "aria-hidden": "true" }),
    make("h2", {}, "CredBridge Copilot"), speaker, minimize);
  const log = make("div", { class: "cb-log", role: "log", "aria-label": "Conversation" });
  const form = make("form", { class: "cb-composer" });
  const input = make("input", { class: "cb-input", placeholder: "Ask about your passport", "aria-label": "Message", maxlength: "4000", required: "" });
  const mic = make("button", { type: "button", "aria-pressed": "false" }, "Mic");
  const send = make("button", { type: "submit", class: "cb-primary" }, "Send");
  const voiceStatus = make("p", { class: "cb-voice-status", role: "status" });
  form.append(input, mic, send, voiceStatus);
  panel.append(header, log, form);
  widget.append(panel, launcher);
  root.append(widget);

  let busy = false;
  let recognition = null;
  let inputChannel = "text";
  input.addEventListener("input", () => {inputChannel = "text";});
  let readAloud = false;
  let latestReply = "";

  function setOpen(open) {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) {
      log.scrollTop = log.scrollHeight;
      input.focus();
    } else {
      recognition?.abort();
      window.speechSynthesis?.cancel();
      launcher.focus();
    }
  }

  launcher.onclick = () => setOpen(panel.hidden);
  minimize.onclick = () => setOpen(false);
  widget.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) setOpen(false);
  });
  speaker.onclick = () => {
    if (!window.speechSynthesis) {
      voiceStatus.textContent = "Speech playback is unavailable in this browser.";
      return;
    }
    readAloud = !readAloud;
    speaker.setAttribute("aria-pressed", String(readAloud));
    speaker.textContent = readAloud ? "Mute" : "Read aloud";
    if (readAloud) speak(latestReply);
    else window.speechSynthesis.cancel();
  };

  const request = transport;

  async function transport(path, body) {
    const response = await fetch(api + path, body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error("Request failed");
    return response.json();
  }

  function addMessage(text, isOwner = false) {
    const card = make("article", { class: isOwner ? "cb-message cb-owner" : "cb-message" });
    card.append(make("p", {}, text));
    log.append(card);
    log.scrollTop = log.scrollHeight;
    return card;
  }

  function speak(text) {
    if (!readAloud || panel.hidden) return;
    const voice = window.speechSynthesis.getVoices().find(item =>
      item.localService && item.lang.toLowerCase().startsWith(speechLanguage.split("-")[0].toLowerCase()));
    if (!voice) {
      voiceStatus.textContent = "Waiting for a local "+speechLanguage+" voice. The reply is available in chat.";
      return;
    }
    voiceStatus.textContent = "";
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.onerror = event => {
      if (readAloud && !["interrupted","canceled"].includes(event.error)) {
        voiceStatus.textContent = "Speech playback failed. The reply is available in chat.";
      }
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  window.speechSynthesis?.addEventListener("voiceschanged", () => {
    if (voiceStatus.textContent?.startsWith("Waiting for a local")) speak(latestReply);
  });

  function render(reply) {
    latestReply = [reply.text, ...(reply.rows || []).map(([label,value]) => label + ": " + value + ".")].join(" ");
    if (reply.action || reply.state) log.querySelectorAll("form.cb-actions").forEach(form => form.remove());
    const card = addMessage(reply.text);
    if (reply.rows?.length) {
      const list = make("dl", { class: "cb-rows" });
      for (const [label, value] of reply.rows) {
        const row = make("div");
        row.append(make("dt", {}, label), make("dd", {}, value));
        list.append(row);
      }
      card.append(list);
    }

    const actions = make("div", { class: "cb-actions" });
    for (const suggestion of reply.suggestions ?? []) {
      const button = make("button", { type: "button" }, suggestion);
      button.onclick = () => submit(suggestion);
      actions.append(button);
    }
    if (reply.valueField) {
      const valueForm = make("form", {class:"cb-actions"});
      const fieldInput = make("input", {class:"cb-input", required:"", maxlength:"160", "aria-label":"New " + reply.valueField, placeholder:"New " + reply.valueField});
      valueForm.append(fieldInput,make("button",{type:"submit"},"Preview change"));
      valueForm.onsubmit = async event => {
        event.preventDefault();
        if (await exchange("/message",{message:fieldInput.value, control:"field_value"},fieldInput.value)) valueForm.remove();
      };
      card.append(valueForm);
    }
    if (reply.offerShare) {
      const share = make("button", {type:"button"}, "Prepare demo share");
      share.onclick = () => exchange("/message", {message:"preview disclosure", control:"request_demo_share"});
      actions.append(share);
    }
    if (reply.action) {
      const sharing = reply.action.kind === "share";
      const confirmation = make("form", { class: "cb-actions" });
      const code = make("input", {
        class: "cb-input cb-code", "aria-label": "Demo verification code",
        placeholder: "6-digit demo code", inputmode: "numeric", maxlength: "6", pattern: "[0-9]{6}", required: "",
      });
      if (reply.action.stepUp) confirmation.append(code);
      confirmation.append(make("button", { type: "submit", class: "cb-primary" }, sharing ? "Confirm share" : reply.action.kind === "edit" ? "Save change" : "Confirm link"));
      const cancel = make("button", { type: "button" }, "Cancel");
      cancel.onclick = async () => {
        if (await exchange("/message", {message:"Cancel", control:"cancel_proposal", token:reply.action.token}, "Cancel")) confirmation.remove();
      };
      confirmation.append(cancel);
      confirmation.onsubmit = async event => {
        event.preventDefault();
        if (await exchange("/confirm", { token: reply.action.token, code: reply.action.stepUp ? code.value : undefined })) {
          confirmation.remove();
        }
      };
      card.append(confirmation);
    }
    if (actions.childElementCount) card.append(actions);
    log.scrollTop = log.scrollHeight;
    if (reply.state) onState(reply.state);
    speak(latestReply);
  }

  async function exchange(path, payload, ownerMessage) {
    if (busy) return false;
    busy = send.disabled = true;
    if (ownerMessage) addMessage(ownerMessage, true);
    try {
      render(await request(path, payload));
      return true;
    } catch {
      addMessage("I couldn’t reach CredBridge. Try again.");
      return false;
    } finally {
      busy = send.disabled = false;
    }
  }

  async function submit(message) {
    if (await exchange("/message", { message, invoiceId: getInvoiceId(), channel: message === input.value.trim() ? inputChannel : "text" }, message)) {
      if (input.value.trim() === message) input.value = "";
      return true;
    }
    return false;
  }

  form.onsubmit = event => {
    event.preventDefault();
    const message = input.value.trim();
    if (message) submit(message);
  };

  const voiceHelp = make("details");
  const commandMenu = make("select", {"aria-label":"Voice command to train"});
  for (const command of voiceCommands) commandMenu.append(make("option",{value:command},command));
  const enroll = make("button",{type:"button"},"Record example");
  voiceHelp.append(make("summary",{},"Voice commands"),commandMenu,enroll);
  const meter=make("meter",{min:"0",max:"1",value:"0","aria-label":"Microphone input level",hidden:""});
  form.append(voiceHelp,meter);
  enroll.onclick = () => startVoice(commandMenu.value);
  mic.onclick = () => startVoice();
  function startVoice(enrollCommand = "") {
    if (recognition) {
      recognition.stop();
      return;
    }
    if(!enrollCommand && location.protocol==="file:"){
      voiceStatus.textContent="Open the local server edition for Whisper dictation.";
      return;
    }
    const instance = createLocalRecognizer?.(enrollCommand);
    if (!instance) { voiceStatus.textContent = "Microphone unavailable."; return; }
    instance.lang = speechLanguage;
    instance.onresult = event => {
      inputChannel = "voice";
      input.value = event.results[0][0].transcript;
      voiceStatus.textContent = busy ? "Copilot is busy. Press Send to retry your command." : "";
      if (!busy) void submit(input.value.trim());
      input.focus();
    };
    instance.onprocessing = () => { voiceStatus.textContent="Transcribing locally…"; };
    instance.onstart = () => {
      meter.hidden = false;
      voiceStatus.textContent = enrollCommand ? "Recording. Say: " + enrollCommand : "Recording. Speak naturally, then click Stop.";
    };
    instance.onlevel = ({level}) => { meter.value = Math.min(1, level * 10); };
    instance.onenrolled = () => { voiceStatus.textContent = "Example saved locally. Try the command using Mic."; };
    instance.onerror = event => { voiceStatus.textContent = event.error; };
    instance.onend = () => {
      recognition = null;
      meter.hidden = true;
      meter.value = 0;
      mic.textContent = "Mic";
      mic.classList.remove("cb-listening");
      mic.setAttribute("aria-pressed", "false");
      if (voiceStatus.textContent === "Listening…") voiceStatus.textContent = "";
    };
    try {
      recognition = instance;
      mic.textContent = "Stop";
      mic.classList.add("cb-listening");
      mic.setAttribute("aria-pressed", "true");
      voiceStatus.textContent = "Waiting for microphone access…";
      instance.start();
    } catch {
      recognition = null;
      voiceStatus.textContent = "Microphone could not start.";
    }
  };

  render({
    text: "How can I help with your business passport?",
    suggestions: ["Why is this invoice pending?", "Edit my details", "What will the lender see?"],
  });
  request("/state").then(onState).catch(() => {});
}

const demo = document.querySelector(".cb-demo #copilot-root");
if (demo) mountCopilot(demo, {
  getInvoiceId: () => "104",
  onState: state => {
    if (state.profile) {
      document.querySelector("#cb-business").textContent = state.profile["business name"];
      document.querySelector("#cb-profile").replaceChildren(...Object.entries(state.profile).flatMap(([key,value]) =>
        [make("dt", {}, key), make("dd", {}, value || "Not provided")]));
    }
    document.querySelector("#cb-invoice-status").textContent = state.status;
    document.querySelector("#cb-share-status").textContent = state.shared ? "Lender access · Shared in demo" : "Lender access · Private";
    document.querySelector("#cb-events").replaceChildren(...(state.activity.length ? state.activity : ["No changes yet."])
      .map(item => make("li", {}, item)));
  },
});

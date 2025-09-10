const socket = io();
let localStream;
let pc;
let roomId = new URLSearchParams(window.location.search).get("room");

// UI elements
const appEl = document.getElementById("app");
const newRoomBtn = document.getElementById("newRoom");
const joinBtn = document.getElementById("joinBtn");
const roomInput = document.getElementById("roomInput");
const startBtn = document.getElementById("startBtn");
const muteBtn = document.getElementById("muteBtn");
const leaveBtn = document.getElementById("leaveBtn");
const localVideo = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");
const messages = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const roomInfo = document.getElementById("roomInfo");

function appendMessage(msg){
  const div=document.createElement("div");
  div.textContent=msg;
  messages.appendChild(div);
}

newRoomBtn.onclick=()=>{window.location='/new'};
joinBtn.onclick=()=>{
  roomId=roomInput.value;
  if(roomId){joinRoom(roomId)}
};
startBtn.onclick=startCamera;
muteBtn.onclick=()=>{
  if(localStream){
    let track=localStream.getAudioTracks()[0];
    track.enabled=!track.enabled;
    muteBtn.textContent=track.enabled?"Mute Mic":"Unmute Mic";
  }
};
leaveBtn.onclick=()=>{window.location="/"};
sendBtn.onclick=()=>{
  const msg=messageInput.value;
  if(msg){
    socket.emit("chat",{roomId,message:msg});
    appendMessage("Me: "+msg);
    messageInput.value="";
  }
};

function startCamera(){
  navigator.mediaDevices.getUserMedia({video:true,audio:true}).then(stream=>{
    localStream=stream;
    localVideo.srcObject=stream;
    if(pc){
      stream.getTracks().forEach(t=>pc.addTrack(t,stream));
    }
  });
}

function createPeerConnection(){
  pc=new RTCPeerConnection();
  pc.onicecandidate=e=>{
    if(e.candidate){
      socket.emit("ice-candidate",{to:remoteId,candidate:e.candidate});
    }
  };
  pc.ontrack=e=>{
    remoteVideo.srcObject=e.streams[0];
  };
  if(localStream){
    localStream.getTracks().forEach(t=>pc.addTrack(t,localStream));
  }
}

let remoteId=null;

function joinRoom(id){
  socket.emit("join-room",{roomId:id},({peers})=>{
    appEl.classList.remove("hidden");
    roomInfo.textContent="Room: "+id;
    if(peers.length>0){
      remoteId=peers[0];
      createPeerConnection();
      pc.createOffer().then(offer=>{
        pc.setLocalDescription(offer);
        socket.emit("offer",{to:remoteId,offer});
      });
    }
  });
}

socket.on("peer-joined",({id})=>{
  if(!remoteId){
    remoteId=id;
    createPeerConnection();
  }
});

socket.on("offer",async({from,offer})=>{
  remoteId=from;
  createPeerConnection();
  await pc.setRemoteDescription(new RTCSessionDescription(offer));
  const answer=await pc.createAnswer();
  await pc.setLocalDescription(answer);
  socket.emit("answer",{to:from,answer});
});

socket.on("answer",async({from,answer})=>{
  await pc.setRemoteDescription(new RTCSessionDescription(answer));
});

socket.on("ice-candidate",async({from,candidate})=>{
  try{await pc.addIceCandidate(new RTCIceCandidate(candidate));}catch(e){console.error(e)}
});

socket.on("chat",({from,message})=>{
  appendMessage(from+": "+message);
});

if(roomId){joinRoom(roomId)}

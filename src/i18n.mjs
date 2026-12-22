// @ts-check

/** @typedef {'en' | 'am' | 'om'} Locale */

export const LOCALES = /** @type {const} */ (["en", "am", "om"]);

/** @type {Record<Locale, string>} */
export const LOCALE_LABELS = {
  en: "English",
  am: "አማርኛ",
  om: "Afaan Oromoo",
};

/** @type {Record<Locale, Record<string, string>>} */
export const COPY = {
  en: {
    tagline: "Eyes-free guided breathing",
    homeTitle: "A tide you can follow without looking.",
    lede: "Spoken cues in English, Amharic, and Afaan Oromo. The pace can start near your own rhythm, then ease toward six breaths a minute.",
    waitingTide: "The tide is waiting.",
    homeCaption: "No camera on this screen.",
    working: "Starting",
    hostedLive: "Live sensing is in the desktop app. This page keeps the camera off.",
    startWait: "Starting. The other actions wait until this one finishes.",
    disclaimer:
      "NefasTide is a non-medical wellness tool for mindful breathing, for adults 18 and older. It is not for diagnosis or treatment.",
    wellbeingBanner:
      "Everyday wellbeing experience only. Not cleared for medical diagnosis, treatment, or clinical decision-making.",
    dOptIn: "The camera stays off until you agree. Esc turns it off at once.",
    dFrames: "Frames stay on this device. They are not saved or uploaded.",
    dHistory: "No breathing or pulse history is kept. You can delete local preferences.",
    dOnline:
      "Live sensing needs internet only to validate the Presage API key and count credits. It does not run offline.",
    dTelemetry:
      "Usage telemetry is off. Live mode still makes Presage API calls to check the key and count credits.",
    dLocal:
      "Cues are written in this app and spoken on this device. No outside service writes them.",
    optIn: "I agree to turn the camera on for this session.",
    liveAction: "Live companion",
    timerAction: "Camera-free timer",
    agreeFirst: "Agree above before the camera can open.",
    desktopOnly:
      "Live sensing runs in the desktop app. Frames stay on the device and are not saved or uploaded. Internet is only for the Presage key check and credit count. The camera-free timer works here.",
    matchBreath: "Match my breath first",
    gentleAction: "Start a gentle tide",
    pause: "Pause",
    resume: "Resume",
    stop: "Stop",
    settings: "Settings",
    speech: "Spoken coach",
    speakTide: "Speak in, hold, and out",
    sound: "Tide sound",
    apiKey: "Presage API key",
    rememberKey: "Remember the key on this device",
    camera: "Camera",
    cameraLocked: "Confirm you are 18 or older and agree to the camera before choosing one.",
    breathingOnlySetting: "Breathing signals only",
    deletePrefs: "Delete local preferences",
    confirmDelete: "Confirm delete",
    deleteArmed: "Press again to delete language, speech, sound, and the saved key.",
    close: "Close",
    keyboard:
      "Space starts or pauses. R toggles the scripted sample. M toggles the eyes-closed status voice. L changes language. Esc ends the session. On a live camera session, Esc turns the camera off.",
    guidedPace: "Guided pace",
    perMinute: "breaths each minute",
    pulse: "Pulse",
    breathing: "Breathing",
    rhythmVar: "Heart rhythm variation (HRV)",
    settling: "Settling",
    previewAlt: "Low resolution preview. Not saved.",
    previewOff: "No preview is stored.",
    language: "Language",
    captionsNote: "Captions stay on, even if this device has no voice for the language.",
    noHistory: "No breathing or pulse history is kept on this device.",
    reconnectBanner:
      "The Presage key check dropped. Frames are still on this device. Reconnecting.",
    sampleCue: "This is a sample of the spoken coach. It is not a camera reading.",
    sampleButton: "Hear a sample cue",
    gentleStarted: "A gentle tide is starting, then easing toward six breaths a minute.",
    rhythmStarted: "Starting from your rhythm, then easing toward six breaths a minute.",
    markPrompt: "Press Space at the top of three easy breaths.",
    breathMark: "Breath",
    uneven: "Those marks were too uneven. Try three easy breaths again.",
    calibrating: "Settling. The tide waits for a steady signal.",
    waiting: "Waiting for a steady signal.",
    paused: "Paused.",
    inhale: "In.",
    exhale: "Out.",
    hold: "Hold.",
    moveCloser: "Come a little closer.",
    moveBack: "Move back a little.",
    brighterLight: "Find a brighter light.",
    softerLight: "The light is harsh. Soften it.",
    holdStill: "Hold still while this settles.",
    ready: "You are set. Follow the tide.",
    faceCamera: "Turn your face toward the camera.",
    faceSize: "Adjust your distance so one face fills the frame.",
    chestVisible: "Keep your upper chest in the frame.",
    faceLower: "Lower your face in the frame.",
    faceHigher: "Raise your face in the frame.",
    onePerson: "Only one person in view.",
    lowFps: "The picture is too slow. Waiting.",
    fpsOk: "The picture is steady again. Numbers wait for a fresh signal.",
    unstable: "Still settling. The tide is waiting.",
    offline: "Camera-free timer. No camera, no network.",
    reconnecting: "The key check paused. Trying again.",
    reconnected: "The key check is back.",
    stopped: "Camera off.",
    sampleStopped: "Scripted sample stopped. The camera stayed off.",
    blocked: "This device cannot open a live session.",
    limited: "Live sensing is limited on this device.",
    inconclusive: "Readiness is not clear yet. The camera stays off.",
    keyRejected: "That key was not accepted. The camera stays off.",
    credits: "The key has no credits left for a live session. The timer still works.",
    configuration: "Those signals could not start. Try breathing signals only, or use the timer.",
    cameraUnavailable: "That camera did not open. Pick another in Settings, or use the timer.",
    sessionError: "The live session stopped. The timer still works.",
    sessionEnded:
      "The picture stayed too slow, so the live session ended. Start it again when you are ready. The timer still works.",
    prefsCleared: "Local preferences deleted.",
    tideLabel: "Breathing tide",
    breathingOnly: "Pulse signals did not start. Breathing signals only.",
    limitedContinue: "Live sensing is limited here. The camera opens only because you agreed.",
    keyPlaceholder: "Paste key",
    noCameras: "No camera was found. You can still use the timer.",
    defaultCamera: "Default camera",
    timerTitle: "Camera-free timer",
    liveTitle: "Live companion",
    countdown: "Settling",
    disclosures: "Before you begin",
    skip: "Skip to the tide",
    keyMissing: "Add a Presage API key in Settings. The camera stays off without one.",
    hintSpace: "Start, pause, or resume",
    hintMute: "Status voice",
    hintReplay: "Scripted sample",
    hintLang: "Next language",
    hintEsc: "End session",
    hintEscLive: "On a live camera session, Esc turns the camera off.",
    shortcuts: "Shortcuts",
    statusVoiceOn: "Status voice on.",
    statusVoiceOff: "Status voice off.",
    errorTitle: "Something went wrong",
    errorBody: "This screen hit an unexpected error. Reload to try again. The camera stays off.",
    errorReload: "Reload",
    statusCamera: "Camera",
    statusTide: "Tide",
    statusReady: "Ready",
    statusLimited: "Limited",
    statusBlocked: "Blocked",
    statusUnclear: "Unclear",
    statusOff: "Off",
    statusLocked: "Locked",
    adultNotice: "18+ adult wellness notice",
    adultConfirm: "I confirm I am 18 or older.",
    adultRequired: "Confirm you are 18 or older before the camera can open.",
    sampleReplay: "Scripted Sample",
    sampleReplayNote:
      "Scripted clock written in this app. Not a camera reading and not SDK output.",
    settlingLeft: "Settling, about {n} s left",
    signalRate: "Metric cadence",
    signalRateIdle: "No metric packets yet",
    signalRateNote:
      "Counts metric packets the SDK sent. Not a camera frame rate. Blank until a packet arrives.",
    metricSlow: "Metric updates are slow.",
    fileMetricSlow: "File metric updates are slow. The camera stays off.",
    phaseChime: "Phase chime",
    talking: "Talking",
    warmLeft: "{n}s",
    liveCamera: "Live Camera",
    livePin: "LIVE CAMERA",
    endedPin: "SESSION ENDED",
    fileEndedPin: "FILE ENDED",
    centerFace: "Center face in soft light",
    breathLocked: "Breathing signal locked",
    breathLockedTrace: "Breathing signal locked from the chest trace.",
    breathLockedRate:
      "Breathing rate is steady. The chest trace has not settled, so the tide follows that rate.",
    paceFromTrace: "Chest trace",
    paceFromRate: "Breathing rate, trace not settled",
    audioPacer: "Audio pacer",
    pacerOn: "On",
    pacerOff: "Off",
    stale: "Not fresh",
    cAdult: "Adults 18 and older only.",
    cWellness: "A non-medical wellness tool for mindful breathing. Not for diagnosis or treatment.",
    cLocal:
      "Camera frames stay on this device and are used only for breathing, pulse, and heart rhythm variation (HRV). The on-screen preview stays in memory for this session and is not saved.",
    cTelemetry: "Telemetry is off. Video is not saved in the cloud.",
    cStop: "You can turn the camera off at any time. Esc does it immediately.",
    cModes:
      "Live Camera reads the sensor. A video file is handed to the SDK and the camera stays off. Scripted Sample is written in this app. It is not a recording and not SDK output.",
    statusCues: "Eyes-closed status",
    signalPaused: "Camera signal paused, holding steady pace.",
    warmingUp: "Warming up",
    pulseWindow: "Pulse 12s",
    breathWindow: "Breath 30s",
    hrvWindow: "HRV RMSSD 60s",
    tryCamera: "Try the camera again",
    resumed: "Tide resumed.",
    browserBanner:
      "Browser scripted preview. Run Electron locally with a SmartSpectra key for live camera sensing. This page is not a recording and not SDK output.",
    samplePin: "SCRIPTED SAMPLE",
    scriptedValue: "Scripted, not measured",
    fileAction: "Play a video file",
    fileEmpty: "No video file yet. The camera stays off, and no number is filled in.",
    fileNote:
      "Desktop only. NefasTide calls useFile on this video. The camera stays off. A missing file does not start the SDK, and no number is filled in.",
    filePath: "Video file",
    fileBrowse: "Choose a video file",
    filePin: "VIDEO FILE",
    fileBadge: "Video file",
    fileStarting: "The SDK is opening the file. No number until it sends one.",
    fileEnded: "The file finished. Only numbers the SDK already sent stay on screen.",
    fileMissing: "That file is not on this computer. No number was filled in.",
    fileType: "That path is not a video file this app will hand to the SDK.",
    fileAgain: "Play the file again",
    fileWaiting: "Waiting for the SDK. Nothing is filled in.",
    fileCamera: "Off. File input.",
    fileValue: "SDK file, not the camera",
    fileSignal: "The file is waiting on the SDK. The camera stays off.",
    fileSessionError: "The file session stopped. The camera stayed off. The timer still works.",
    fileSessionEnded: "The file picture stayed too slow, so playback ended. The camera stayed off.",
    fileStopped: "Stopped. The camera stayed off.",
    talkingOff: "Talking detection did not start. Breathing and pulse are still requested.",
    talkingGuardOff:
      "Breathing-only mode. The talking guard is off, so speech does not pause the numbers.",
    sdkStarting: "The SDK is starting. No number yet.",
    sdkNote: "SDK note",
    summaryLabel: "SDK session summary",
    summaryEmpty: "The SDK summary had no stable number.",
    summaryFromSdk: "From the SDK, not typed in",
    adultFile: "Confirm you are 18 or older. A video file does not open the camera.",
    fileSession: "The video path stays for this session only. It is not written into page storage.",
    sdkRead: "Read the installed SDK",
    sdkCheck: "Check readiness",
    sdkHonest:
      "These lines are what the installed SDK returned on this computer. They are not pulse, breathing, or heart rhythm numbers.",
    sdkVersion: "SDK version",
    sdkDecoder: "Decoder",
    sdkYes: "Present",
    sdkNo: "Missing",
    sdkCameras: "Cameras reported",
    sdkCamerasUnavailable: "Camera discovery did not run on this computer.",
    sdkCamerasNone: "0. Discovery ran and reported none.",
    sdkCamerasHeld: "Not listed until you confirm you are 18 or older and agree to the camera.",
    sdkCodes: "Requested metric ids",
    sdkDropped: "Dropped metric id",
    sdkIdle: "Not read yet. This is not a measurement.",
    sdkMissing: "The SDK package did not load on this computer.",
    sdkBusy: "Reading the installed SDK.",
    sdkReasonLabel: "SDK reason",
    sdkTelemetry: "This app passes enableTelemetry false.",
    sdkFilePace: "File playback spacing requested, ms",
    sdkFileCap: "File length cap requested, s",
    cFrames:
      "Camera frames are processed in memory on this device. They are not stored and not uploaded.",
    cNetwork:
      "enableTelemetry: false stops telemetry sessions and readiness reports. Authenticated TLS calls to Presage servers still run for the key check and for measurement processing. This is not an offline mode and it is not anonymous telemetry.",
    cStorage:
      "Saved on this device, only if you leave them on: language, speech, tide sound, status voice, and camera choice. They live in page storage under nefastide.prefs. A remembered API key is encrypted by the desktop app and is not written into that entry. A chosen video path stays in memory for this session and is not written there either. No breathing or pulse history is saved.",
    cDeletion:
      "Delete local preferences clears page storage and the encrypted desktop key in one step. There is no folder of saved frames.",
    cSdkTelemetry: "The SDK is constructed with enableTelemetry: false.",
    cAi: "Optional AI services: none. Cues are written in this app and spoken by the operating system.",
    consentRequired: "Confirm you are 18 or older and agree to the camera before it can open.",
    decoderMissing: "The measurement decoder is missing, so the camera stays off.",
    savedKey: "A key is saved on this device. It is not written into page storage.",
    keyStoreUnavailable: "This computer cannot store the key safely. It was not saved.",
    keyStays:
      "The key stays in this field for the session. Remember stores it only in the encrypted desktop vault.",
    showPreview: "Show a small live preview",
    previewWaiting: "Preview is on. It appears after the first frame and is not saved.",
  },
  am: {
    tagline: "ያለ እይታ የሚመራ ትንፋሽ",
    homeTitle: "ሳይመለከቱ ሊከተሉት የሚችሉ ማዕበል።",
    lede: "በእንግሊዝኛ፣ በአማርኛ እና በአፋን ኦሮሞ የሚነገሩ አጫጭር ምልክቶች። ፍጥነቱ ከራስዎ ምት ሊጀምርና ወደ ደቂቃ ስድስት ትንፋሽ ሊቀርብ ይችላል።",
    waitingTide: "ማዕበሉ እየጠበቀ ነው።",
    homeCaption: "በዚህ ገጽ ካሜራ የለም።",
    working: "እየጀመረ ነው",
    hostedLive: "ቀጥታ ስሜት በዴስክቶፕ መተግበሪያው ነው። ይህ ገጽ ካሜራውን ጠፍቶ ያቆያል።",
    startWait: "እየጀመረ ነው። ሌሎቹ እርምጃዎች ይህ እስኪያልቅ ይጠብቃሉ።",
    disclaimer:
      "NefasTide ለ18 እና ከዚያ በላይ ለሆኑ ጎልማሶች የንቃተ ህሊና ትንፋሽ አጋር ነው። የዕለት ተዕለት መረጋጋት መሣሪያ ነው። ለምርመራ ወይም ለህክምና አይደለም። Not for diagnosis or treatment.",
    wellbeingBanner:
      "የዕለት ተዕለት ደህንነት ብቻ። Everyday wellbeing experience only. Not cleared for medical diagnosis, treatment, or clinical decision-making.",
    dOptIn: "ካሜራው እስክትስማሙ ድረስ ጠፍቷል። Esc ወዲያውኑ ያጠፋዋል።",
    dFrames: "ፍሬሞች በዚህ መሣሪያ ላይ ይቆያሉ። አይቀመጡም፣ አይላኩም።",
    dHistory: "የትንፋሽ ወይም የትርታ ታሪክ አይቀመጥም። የአካባቢ ምርጫዎችን መሰረዝ ይችላሉ።",
    dOnline: "ቀጥታ ስሜት ኢንተርኔት የሚፈልገው የPresage ቁልፍን ለማረጋገጥና ክሬዲት ለመቁጠር ብቻ ነው። ከመስመር ውጭ አይሰራም።",
    dTelemetry: "የአጠቃቀም ቴሌሜትሪ ጠፍቷል። ቀጥታ ሁኔታ ቁልፉን ለማረጋገጥና ክሬዲት ለመቁጠር Presageን አሁንም ይጠራል።",
    dLocal: "ምልክቶቹ በዚህ መተግበሪያ ውስጥ ተጽፈዋል። በዚህ መሣሪያ ላይ ይነገራሉ። የውጭ አገልግሎት አይጽፋቸውም።",
    optIn: "ለዚህ ክፍለ ጊዜ ካሜራው እንዲበራ እስማማለሁ።",
    liveAction: "ቀጥታ አጋር",
    timerAction: "ካሜራ የሌለው ሰዓት",
    agreeFirst: "ካሜራው ከመከፈቱ በፊት ከላይ ይስማሙ።",
    desktopOnly:
      "ቀጥታ ስሜት በዴስክቶፕ መተግበሪያው ይሰራል። ፍሬሞች በመሣሪያው ላይ ይቆያሉ፣ አይቀመጡም፣ አይላኩም። ኢንተርኔት ለቁልፍ ማረጋገጫና ለክሬዲት ቆጠራ ብቻ ነው። ካሜራ የሌለው ሰዓት እዚህ ይሰራል።",
    matchBreath: "መጀመሪያ ትንፋሼን አዛምድ",
    gentleAction: "ለስላሳ ማዕበል ጀምር",
    pause: "አሳርፍ",
    resume: "ቀጥል",
    stop: "አቁም",
    settings: "ቅንብሮች",
    speech: "የድምጽ አሰልጣኝ",
    speakTide: "ይውሰዱ፣ ይያዙ፣ ይልቀቁ ይበል",
    sound: "የማዕበል ድምጽ",
    apiKey: "የPresage ቁልፍ",
    rememberKey: "ቁልፉን በዚህ መሣሪያ ላይ አስታውስ",
    camera: "ካሜራ",
    cameraLocked: "ካሜራ ከመምረጥዎ በፊት 18 ወይም ከዚያ በላይ መሆንዎን ያረጋግጡ እና ለመጠቀም ይስማሙ።",
    breathingOnlySetting: "የትንፋሽ ምልክቶች ብቻ",
    deletePrefs: "የአካባቢ ምርጫዎችን ሰርዝ",
    confirmDelete: "መሰረዙን አረጋግጥ",
    deleteArmed: "እንደገና ይጫኑ። ቋንቋ፣ ንግግር፣ ድምጽ እና የተቀመጠው ቁልፍ ይሰረዛሉ።",
    close: "ዝጋ",
    keyboard:
      "Space ያሳርፋል ወይም ይቀጥላል። R የተጻፈ ናሙና ይቀይራል። M የሁኔታ ድምጽን ያጠፋል። L ቋንቋ ይቀይራል። Esc ክፍለ ጊዜውን ያቆማል። ቀጥታ ካሜራ ከተከፈተ ካሜራውን ያጠፋል።",
    guidedPace: "የሚመራ ፍጥነት",
    perMinute: "ትንፋሽ በደቂቃ",
    pulse: "ትርታ",
    breathing: "ትንፋሽ",
    rhythmVar: "የምት ልዩነት (HRV)",
    settling: "እየተስተካከለ",
    previewAlt: "ዝቅተኛ ጥራት ቅድመ እይታ። አልተቀመጠም።",
    previewOff: "ምንም ቅድመ እይታ አይቀመጥም።",
    language: "ቋንቋ",
    captionsNote: "ለቋንቋው ድምጽ ባይኖርም ጽሑፎቹ ይቆያሉ።",
    noHistory: "በዚህ መሣሪያ ላይ የትንፋሽ ወይም የትርታ ታሪክ አይቀመጥም።",
    reconnectBanner: "የPresage ቁልፍ ማረጋገጫ ተቋርጧል። ፍሬሞች አሁንም በዚህ መሣሪያ ላይ ናቸው። እንደገና በመገናኘት ላይ።",
    sampleCue: "ይህ የድምጽ አሰልጣኝ ናሙና ነው። የካሜራ ንባብ አይደለም።",
    sampleButton: "የናሙና ምልክት ስማ",
    gentleStarted: "ለስላሳ ማዕበል እየጀመረ ነው፣ ከዚያ ወደ ደቂቃ ስድስት ትንፋሽ ይቀርባል።",
    rhythmStarted: "ከእርስዎ ምት እየጀመረ፣ ወደ ደቂቃ ስድስት ትንፋሽ ይቀርባል።",
    markPrompt: "በሦስት ቀላል ትንፋሾች አናት ላይ Space ይጫኑ።",
    breathMark: "ትንፋሽ",
    uneven: "ምልክቶቹ አልተስማሙም። ሦስት ቀላል ትንፋሾችን እንደገና ይሞክሩ።",
    calibrating: "እየተስተካከለ ነው። ማዕበሉ የተረጋጋ ምልክት ይጠብቃል።",
    waiting: "የተረጋጋ ምልክት እንጠብቃለን።",
    paused: "ቆሟል።",
    inhale: "ይውሰዱ።",
    exhale: "ይልቀቁ።",
    hold: "ይያዙ።",
    moveCloser: "ትንሽ ይቅረቡ።",
    moveBack: "ትንሽ ወደኋላ ይሂዱ።",
    brighterLight: "ይበልጥ ብሩህ ብርሃን ያግኙ።",
    softerLight: "ብርሃኑ ጠንካራ ነው። ያለስሉ።",
    holdStill: "እስኪረጋ ድረስ አይንቀሳቀሱ።",
    ready: "ተዘጋጅተዋል። ማዕበሉን ይከተሉ።",
    faceCamera: "ፊትዎን ወደ ካሜራ ያዙሩ።",
    faceSize: "ፊትዎ ፍሬሙን እንዲሞላ ርቀቱን ያስተካክሉ።",
    chestVisible: "የላይኛው ደረትዎ በፍሬሙ ውስጥ ይታይ።",
    faceLower: "ፊትዎን በፍሬሙ ውስጥ ወደ ታች ያውርዱ።",
    faceHigher: "ፊትዎን በፍሬሙ ውስጥ ወደ ላይ ያንሱ።",
    onePerson: "አንድ ሰው ብቻ ይታይ።",
    lowFps: "ምስሉ ቀርፋፋ ነው። እንጠብቃለን።",
    fpsOk: "ምስሉ እንደገና የተረጋጋ ነው። ቁጥሮች አዲስ ምልክት ይጠብቃሉ።",
    unstable: "እየተረጋጋ ነው። ማዕበሉ ይጠብቃል።",
    offline: "ካሜራ የሌለው ሰዓት። ካሜራም አውታረ መረብም የለም።",
    reconnecting: "የቁልፍ ማረጋገጫ ቆሟል። እንደገና እየሞከረ ነው።",
    reconnected: "የቁልፍ ማረጋገጫ ተመልሷል።",
    stopped: "ካሜራው ጠፍቷል።",
    sampleStopped: "የተጻፈ ናሙና ቆሟል። ካሜራው ጠፍቶ ነበር።",
    blocked: "ይህ መሣሪያ የቀጥታ ክፍለ ጊዜ መክፈት አይችልም።",
    limited: "በዚህ መሣሪያ ላይ ቀጥታ ስሜት ውስን ነው።",
    inconclusive: "ዝግጁነቱ ገና ግልጽ አይደለም። ካሜራው ጠፍቷል።",
    keyRejected: "ቁልፉ አልተቀበለም። ካሜራው ጠፍቷል።",
    credits: "ለቀጥታ ክፍለ ጊዜ ክሬዲት አልቀረም። ሰዓቱ አሁንም ይሰራል።",
    configuration: "ምልክቶቹ መጀመር አልቻሉም። የትንፋሽ ምልክቶችን ብቻ ይሞክሩ፣ ወይም ሰዓቱን ይጠቀሙ።",
    cameraUnavailable: "ያ ካሜራ አልተከፈተም። በቅንብሮች ሌላ ይምረጡ፣ ወይም ሰዓቱን ይጠቀሙ።",
    sessionError: "የቀጥታ ክፍለ ጊዜ ቆሟል። ሰዓቱ አሁንም ይሰራል።",
    sessionEnded: "ምስሉ በጣም ቀርፋፋ ስለነበር የቀጥታ ክፍለ ጊዜ ተጠናቋል። ዝግጁ ሲሆኑ እንደገና ይጀምሩ። ሰዓቱ አሁንም ይሰራል።",
    prefsCleared: "የአካባቢ ምርጫዎች ተሰርዘዋል።",
    tideLabel: "የትንፋሽ ማዕበል",
    breathingOnly: "የትርታ ምልክቶች አልተጀመሩም። የትንፋሽ ምልክቶች ብቻ።",
    limitedContinue: "ቀጥታ ስሜት እዚህ ውስን ነው። ካሜራው የሚከፈተው ስለተስማሙ ብቻ ነው።",
    keyPlaceholder: "ቁልፍ ይለጥፉ",
    noCameras: "ካሜራ አልተገኘም። ሰዓቱን መጠቀም ይችላሉ።",
    defaultCamera: "ነባሪ ካሜራ",
    timerTitle: "ካሜራ የሌለው ሰዓት",
    liveTitle: "ቀጥታ አጋር",
    countdown: "እየተስተካከለ",
    disclosures: "ከመጀመርዎ በፊት",
    skip: "ወደ ማዕበሉ እለፍ",
    keyMissing: "በቅንብሮች የPresage ቁልፍ ያክሉ። ያለ እሱ ካሜራው ጠፍቶ ይቆያል።",
    hintSpace: "አሳርፍ ወይም ቀጥል",
    hintMute: "የሁኔታ ድምጽ",
    hintReplay: "የተጻፈ ናሙና",
    hintLang: "ቀጣይ ቋንቋ",
    hintEsc: "ክፍለ ጊዜ አቁም",
    hintEscLive: "በቀጥታ ካሜራ ክፍለ ጊዜ Esc ካሜራውን ያጠፋል።",
    shortcuts: "አቋራጮች",
    statusVoiceOn: "የሁኔታ ድምጽ በርቷል።",
    statusVoiceOff: "የሁኔታ ድምጽ ጠፍቷል።",
    errorTitle: "አንድ ችግር ተፈጥሯል",
    errorBody: "ይህ ገጽ ያልተጠበቀ ችግር አጋጥሞታል። እንደገና ይጫኑ። ካሜራው ጠፍቶ ይቆያል።",
    errorReload: "እንደገና ጫን",
    statusCamera: "ካሜራ",
    statusTide: "ማዕበል",
    statusReady: "ዝግጁ",
    statusLimited: "ውስን",
    statusBlocked: "ተዘግቷል",
    statusUnclear: "ግልጽ አይደለም",
    statusOff: "ጠፍቷል",
    statusLocked: "ተቆልፏል",
    adultNotice: "የ18+ ጎልማሶች ማስታወሻ",
    adultConfirm: "ዕድሜዬ 18 ወይም ከዚያ በላይ መሆኑን አረጋግጣለሁ።",
    adultRequired: "ካሜራው ከመከፈቱ በፊት ዕድሜዎ 18 ወይም ከዚያ በላይ መሆኑን ያረጋግጡ።",
    sampleReplay: "የተጻፈ ናሙና",
    sampleReplayNote: "በመተግበሪያው ውስጥ የተጻፈ ሰዓት። የካሜራ ንባብ አይደለም። የSDK ውጤት አይደለም።",
    settlingLeft: "እየተስተካከለ፣ ወደ {n} ሰከንድ ቀርቷል",
    signalRate: "የመለኪያ ፍጥነት",
    signalRateIdle: "የመለኪያ ጥቅል እስካሁን የለም",
    signalRateNote: "SDK የላከውን የመለኪያ ጥቅል ይቆጥራል። የካሜራ ፍሬም ፍጥነት አይደለም። ጥቅል እስኪመጣ ድረስ ባዶ ነው።",
    metricSlow: "የመለኪያ ዝማኔ ቀርፏል።",
    fileMetricSlow: "የፋይል መለኪያ ዝማኔ ቀርፏል። ካሜራው ጠፍቷል።",
    phaseChime: "የደረጃ ጥሪ",
    talking: "እየተናገሩ ነው",
    warmLeft: "{n} ሰ",
    liveCamera: "ቀጥታ ካሜራ",
    livePin: "ቀጥታ ካሜራ",
    endedPin: "ክፍለ ጊዜ ተጠናቋል",
    fileEndedPin: "ፋይሉ አለቀ",
    centerFace: "ፊትዎን በለስላሳ ብርሃን መካከል ያድርጉ",
    breathLocked: "የትንፋሽ ምልክት ተቆልፏል",
    breathLockedTrace: "የትንፋሽ ምልክት ከደረት አሻራ ተቆልፏል።",
    breathLockedRate: "የትንፋሽ መጠን የተረጋጋ ነው። የደረት አሻራ አልተስተካከለም፣ ማዕበሉ ያንን መጠን ይከተላል።",
    paceFromTrace: "የደረት አሻራ",
    paceFromRate: "የትንፋሽ መጠን፣ አሻራ አልተስተካከለም",
    audioPacer: "የድምጽ አመልካች",
    pacerOn: "በርቷል",
    pacerOff: "ጠፍቷል",
    stale: "አልታደሰም",
    cAdult: "ከ18 ዓመት በላይ ለሆኑ ጎልማሶች ብቻ።",
    cWellness: "ለንቃተ ህሊና ትንፋሽ የዕለት ተዕለት መሣሪያ ነው። ለጤና ውሳኔ አይደለም።",
    cLocal:
      "የካሜራ ፍሬሞች በዚህ መሣሪያ ላይ ብቻ ይሰራሉ። ለትንፋሽ፣ ለትርታ እና ለምት ልዩነት ብቻ። ቅድመ እይታው ለዚህ ክፍለ ጊዜ በማስታወሻ ውስጥ ብቻ ነው፣ አይቀመጥም።",
    cTelemetry: "የአጠቃቀም ሪፖርት ጠፍቷል። ቪዲዮ ወደ ደመና አይላክም።",
    cStop: "ካሜራውን በማንኛውም ጊዜ ማጥፋት ይችላሉ። Esc ወዲያውኑ ያጠፋዋል።",
    cModes:
      "ቀጥታ ካሜራ ዳሳሹን ያነባል። የቪዲዮ ፋይል ለSDK ይሰጣል፣ ካሜራው ጠፍቶ ይቆያል። የተጻፈ ናሙና በመተግበሪያው ውስጥ ተጽፏል። ቀረጻ አይደለም፣ የSDK ውጤትም አይደለም።",
    statusCues: "ያለ እይታ የሁኔታ ድምጽ",
    signalPaused: "የካሜራ ምልክት ቆሟል። ፍጥነቱ በተረጋጋ ሁኔታ ይቀጥላል።",
    warmingUp: "እየተዘጋጀ ነው",
    pulseWindow: "ትርታ 12 ሰ",
    breathWindow: "ትንፋሽ 30 ሰ",
    hrvWindow: "HRV RMSSD 60 ሰ",
    tryCamera: "ካሜራውን እንደገና ሞክር",
    resumed: "ማዕበሉ ቀጥሏል።",
    browserBanner: "የአሳሽ የተጻፈ ቅድመ እይታ። ቀጥታ ካሜራ ለመክፈት Electronን በPresage ቁልፍ ያስኪዱ። ይህ ገጽ ቀረጻ አይደለም።",
    samplePin: "የተጻፈ ናሙና",
    scriptedValue: "የተጻፈ ነው፣ አልተለካም",
    fileAction: "የቪዲዮ ፋይል አጫውት",
    fileEmpty: "የቪዲዮ ፋይል እስካሁን የለም። ካሜራው ጠፍቷል፣ ቁጥርም አይሞላም።",
    fileNote:
      "በዴስክቶፕ ብቻ። NefasTide ይህን ቪዲዮ በ useFile ለSDK ያስረክባል። ካሜራው ጠፍቶ ይቆያል። ፋይሉ ከሌለ SDK አይጀምርም፣ ቁጥርም አይሞላም።",
    filePath: "የቪዲዮ ፋይል",
    fileBrowse: "የቪዲዮ ፋይል ይምረጡ",
    filePin: "የቪዲዮ ፋይል",
    fileBadge: "የቪዲዮ ፋይል",
    fileStarting: "SDK ፋይሉን እየከፈተ ነው። እስኪልክ ድረስ ቁጥር የለም።",
    fileEnded: "ፋይሉ አለቀ። SDK የላከው ቁጥር ብቻ ይቆያል።",
    fileMissing: "ያ ፋይል በዚህ ኮምፒውተር የለም። ምንም ቁጥር አልተሞላም።",
    fileType: "ያ መንገድ ለSDK የሚሰጥ የቪዲዮ ፋይል አይደለም።",
    fileAgain: "ፋይሉን እንደገና አጫውት",
    fileWaiting: "SDKን እየጠበቅን ነው። ምንም አልተሞላም።",
    fileCamera: "ጠፍቷል። የፋይል ግብዓት።",
    fileValue: "የSDK ፋይል፣ ካሜራ አይደለም",
    fileSignal: "ፋይሉ SDKን እየጠበቀ ነው። ካሜራው ጠፍቷል።",
    fileSessionError: "የፋይል ክፍለ ጊዜ ቆሟል። ካሜራው ጠፍቶ ነበር። ሰዓቱ አሁንም ይሠራል።",
    fileSessionEnded: "የፋይሉ ምስል በጣም ስለቀረ መልሶ ማጫወት ቆሟል። ካሜራው ጠፍቶ ነበር።",
    fileStopped: "ቆሟል። ካሜራው ጠፍቶ ነበር።",
    talkingOff: "የንግግር ማወቂያ አልተጀመረም። የትንፋሽ እና የትርታ ጥያቄ አሁንም አለ።",
    talkingGuardOff: "የትንፋሽ ሁነታ ብቻ። የንግግር ጠባቂ ጠፍቷል፣ ስለዚህ ንግግር ቁጥሮችን አያቆምም።",
    sdkStarting: "SDK እየጀመረ ነው። እስካሁን ቁጥር የለም።",
    sdkNote: "የSDK ማስታወሻ",
    summaryLabel: "የSDK ክፍለ ጊዜ ማጠቃለያ",
    summaryEmpty: "የSDK ማጠቃለያ የተረጋጋ ቁጥር አልነበረውም።",
    summaryFromSdk: "ከSDK ነው፣ አልተጻፈም",
    adultFile: "ዕድሜዎ 18 ወይም ከዚያ በላይ መሆኑን ያረጋግጡ። የቪዲዮ ፋይል ካሜራውን አይከፍትም።",
    fileSession: "የቪዲዮ መንገዱ ለዚህ ክፍለ ጊዜ ብቻ ይቆያል። በገጽ ማከማቻ አይጻፍም።",
    sdkRead: "የተጫነውን SDK አንብብ",
    sdkCheck: "ዝግጁነትን አረጋግጥ",
    sdkHonest: "እነዚህ መስመሮች በዚህ ኮምፒውተር ላይ የተጫነው SDK የመለሳቸው ናቸው። የትርታ፣ የትንፋሽ ወይም የምት ቁጥሮች አይደሉም።",
    sdkVersion: "የSDK እትም",
    sdkDecoder: "መፍቻ",
    sdkYes: "አለ",
    sdkNo: "የለም",
    sdkCameras: "የተገኙ ካሜራዎች",
    sdkCamerasUnavailable: "የካሜራ ፍለጋ በዚህ ኮምፒውተር ላይ አልሄደም።",
    sdkCamerasNone: "0። ፍለጋው ሄዶ ምንም አላገኘም።",
    sdkCamerasHeld: "18 ወይም ከዚያ በላይ መሆንዎን እስክያረጋግጡ እና ካሜራውን እስክትስማሙ ድረስ አይዘረዝርም።",
    sdkCodes: "የተጠየቁ የመለኪያ መታወቂያዎች",
    sdkDropped: "የተተወ የመለኪያ መታወቂያ",
    sdkIdle: "ገና አልተነበበም። ይህ መለኪያ አይደለም።",
    sdkMissing: "የSDK ጥቅል በዚህ ኮምፒውተር አልተጫነም።",
    sdkBusy: "የተጫነው SDK እየተነበበ ነው።",
    sdkReasonLabel: "የSDK ምክንያት",
    sdkTelemetry: "ይህ መተግበሪያ ቴሌሜትሪ ጠፍቶ ያስተላልፋል።",
    sdkFilePace: "የፋይል ክፍተት ጥያቄ፣ ሚሴ",
    sdkFileCap: "የፋይል ርዝመት ገደብ ጥያቄ፣ ሰ",
    cFrames: "የካሜራ ፍሬሞች በዚህ መሣሪያ ማስታወሻ ውስጥ ብቻ ይሰራሉ። አይቀመጡም፣ አይላኩም።",
    cNetwork: "ቴሌሜትሪ ጠፍቷል። የቁልፍ ማረጋገጫና መለኪያ አሁንም በTLS ወደ Presage ይሄዳል። ይህ ከመስመር ውጭ አይደለም።",
    cStorage:
      "ቋንቋ፣ ንግግር፣ ድምጽ፣ የሁኔታ ድምጽ እና ካሜራ ሲስማሙ ብቻ በገጽ ማከማቻ nefastide.prefs ይቀመጣሉ። የተዘነበ ቁልፍ በዴስክቶፕ ይመሰጠራል እንጂ በዚያ ግቤት አይጻፍም። የተመረጠ የቪዲዮ መንገድ ለዚህ ክፍለ ጊዜ በማስታወሻ ብቻ ይቆያል። የትንፋሽ ታሪክ አይቀመጥም።",
    cDeletion: "የአካባቢ ምርጫዎችን ሰርዝ የገጽ ማከማቻን እና የተመሰጠረውን ቁልፍ በአንድ ጊዜ ያጸዳል። የተቀመጡ ፍሬሞች ማህደር የለም።",
    cSdkTelemetry: "SDK የሚጀምረው ቴሌሜትሪ ጠፍቶ ነው።",
    cAi: "አማራጭ የውጭ አገልግሎት የለም። ምልክቶቹ በዚህ መተግበሪያ ተጽፈው በመሣሪያው ይነገራሉ።",
    consentRequired: "ካሜራው ከመከፈቱ በፊት 18 ወይም ከዚያ በላይ መሆንዎን ያረጋግጡ እና ይስማሙ።",
    decoderMissing: "የመለኪያ መፍቻ የለም። ካሜራው ጠፍቷል።",
    savedKey: "ቁልፉ በዚህ መሣሪያ ተቀምጧል። በገጽ ማከማቻ አልተጻፈም።",
    keyStoreUnavailable: "ይህ ኮምፒውተር ቁልፉን በደህንነት ማስቀመጥ አይችልም። አልተቀመጠም።",
    keyStays: "ቁልፉ ለዚህ ክፍለ ጊዜ በዚህ ሳጥን ይቆያል። ማስታወሻው በተመሰጠረ የዴስክቶፕ ማከማቻ ብቻ ይቀመጣል።",
    showPreview: "አጭር የካሜራ እይታ አሳይ",
    previewWaiting: "እይታው በርቷል። ከመጀመሪያው ፍሬም በኋላ ይታያል። አይቀመጥም።",
  },
  om: {
    tagline: "Hafuura ija malee qajeelfame",
    homeTitle: "Yaa'ii osoo hin ilaalin hordofuu dandeessan.",
    lede: "Gorsa gabaabaa Afaan Ingiliffaa, Amaariffaa fi Afaan Oromootiin. Saffisni dhahannaa keessan irraa jalqabee gara hafuura jahaa daqiiqatti dhiyaachuu danda'a.",
    waitingTide: "Yaa'ichi eegaa jira.",
    homeCaption: "Kaameeraan fuula kana irratti hin jiru.",
    working: "Jalqabaa jira",
    hostedLive:
      "Hubannoon kallattii appii deeskitooppii keessa jira. Fuulli kun kaameera cufee tura.",
    startWait: "Jalqabaa jira. Tarkaanfiin biraa kun hamma xumuramutti eega.",
    disclaimer:
      "NefasTide gargaaraa hafuuraa of hubannoo nama guddaa 18 fi isaa oliiti. Meeshaa tasgabbii guyyaa guyyaati. Murtoo qorannoo yookaan yaalaaf miti. Not for diagnosis or treatment.",
    wellbeingBanner:
      "Tasgabbii guyyaa guyyaa qofa. Everyday wellbeing experience only. Not cleared for medical diagnosis, treatment, or clinical decision-making.",
    dOptIn: "Kaameeraan hanga hayyamtanitti cufaadha. Esc yeruma sanatti cufa.",
    dFrames: "Fireemonni meeshaa kana irratti hafa. Hin kuufamu, hin ergamu.",
    dHistory: "Seenaan hafuuraa yookaan dhahannaa hin kuufamu. Filannoo naannoo haquu dandeessu.",
    dOnline:
      "Hubannoon kallattii interneetii furtuu Presage mirkaneessuu fi kirediitii lakkaa'uuf qofa barbaada. Offline hin hojjetu.",
    dTelemetry:
      "Odeeffannoon itti fayyadamaa cufaadha. Haalli kallattii furtuu mirkaneessuu fi kirediitii lakkaa'uuf Presage ammas ni waama.",
    dLocal:
      "Gorsi appii kana keessatti barreffama, meeshaa kanatti dubbifamas. Tajaajilli alaa hin barreessu.",
    optIn: "Kaameeraan turtii kanaaf banamuuf nan hayyama.",
    liveAction: "Gargaaraa kallattii",
    timerAction: "Sa'aatii kaameeraa malee",
    agreeFirst: "Kaameeraan dura hayyamuu qaba.",
    desktopOnly:
      "Hubannoon kallattii appii deeskitooppii irratti hojjeta. Fireemonni meeshaa irratti hafa, hin kuufamu, hin ergamu. Interneetiin mirkaneessa furtuu fi lakkaa'insa kirediitiif qofa. Sa'aatii kaameeraa malee asitti hojjeta.",
    matchBreath: "Dursa hafuura koo walsimsiisi",
    gentleAction: "Yaa'ii laafaa jalqabi",
    pause: "Dhaabi",
    resume: "Itti fufi",
    stop: "Cufi",
    settings: "Qindaa'ina",
    speech: "Gorsa dubbii",
    speakTide: "Fudhadhaa, qabadhaa, baasaa dubbadhu",
    sound: "Sagalee yaa'ii",
    apiKey: "Furtuu Presage",
    rememberKey: "Furtuu kana meeshaa kana irratti yaadadhu",
    camera: "Kaameeraa",
    cameraLocked: "Kaameeraa filachuu dura 18 fi isaa oli ta'uu mirkaneessaa, hayyamuu qabdu.",
    breathingOnlySetting: "Mallattoo hafuuraa qofa",
    deletePrefs: "Filannoo naannoo haqi",
    confirmDelete: "Haqiinsa mirkaneessi",
    deleteArmed: "Irra deebi'ii tuqi. Afaan, dubbii, sagalee fi furtuun kuufame ni haqamu.",
    close: "Cufi",
    keyboard:
      "Space dhaaba yookaan itti fufa. R fakkeenya barreeffame jijjiira. M sagalee haalaa cufa. L afaan jijjiira. Esc tajaajila dhaaba. Kaameeraa kallattii yoo baname kaameeraa cufa.",
    guidedPace: "Saffisa qajeelfame",
    perMinute: "hafuura daqiiqatti",
    pulse: "Dhahannaa",
    breathing: "Hafuura",
    rhythmVar: "Garaagarummaa dhahannaa (HRV)",
    settling: "Sirreeffamaa",
    previewAlt: "Ilaalcha sadarkaa gadaanaa. Hin kuufamne.",
    previewOff: "Ilaalchi tokkollee hin kuufamu.",
    language: "Afaan",
    captionsNote: "Sagaleen afaanichaa hin jiraanneyyuu barreeffamni ni tura.",
    noHistory: "Seenaan hafuuraa yookaan dhahannaa meeshaa kana irratti hin kuufamu.",
    reconnectBanner:
      "Mirkaneessi furtuu Presage cite. Fireemonni ammayyuu meeshaa kana irratti jiru. Irra deebi'ee wal qunnamsiisaa jira.",
    sampleCue: "Kun fakkeenya gorsa dubbiiti. Dubbisiisa kaameeraa miti.",
    sampleButton: "Fakkeenya gorsaa dhaggeeffadhu",
    gentleStarted:
      "Yaa'ii laafaa jalqabaa jira, sana booda gara hafuura jahaa daqiiqatti dhiyaata.",
    rhythmStarted:
      "Dhahannaa keessan irraa jalqaba, sana booda gara hafuura jahaa daqiiqatti dhiyaata.",
    markPrompt: "Hafuura salphaa sadii irra Space cuqaasaa.",
    breathMark: "Hafuura",
    uneven: "Mallattoonni wal hin simne. Hafuura salphaa sadii irra deebi'aa yaalaa.",
    calibrating: "Sirreeffamaa jira. Yaa'ichi mallattoo tasgabbaa'aa eega.",
    waiting: "Mallattoo tasgabbaa'aa eegaa jira.",
    paused: "Dhaabateera.",
    inhale: "Fudhadhaa.",
    exhale: "Baasaa.",
    hold: "Qabadhaa.",
    moveCloser: "Xiqqoo dhiyaadhaa.",
    moveBack: "Xiqqoo duuba deebi'aa.",
    brighterLight: "Ifa caalu barbaadaa.",
    softerLight: "Ifni jabaadha. Laafisaa.",
    holdStill: "Hanga tasgabbaa'utti hin socho'inaa.",
    ready: "Qophooftaniittu. Yaa'icha hordofaa.",
    faceCamera: "Fuula keessan gara kaameeraatti godhaa.",
    faceSize: "Fulaan keessan fireemii akka guutu fageenya sirreessaa.",
    chestVisible: "Qoma keessan ol'aanaa fireemii keessa haa mul'atu.",
    faceLower: "Fulaa keessan fireemii keessatti gadi xiqqeessaa.",
    faceHigher: "Fulaa keessan fireemii keessatti ol kaasa.",
    onePerson: "Nama tokko qofa haa mul'atu.",
    lowFps: "Suuraan suutaadha. Eegaa jira.",
    fpsOk: "Suuraan ammas tasgabbaa'eera. Lakkoofsi mallattoo haaraa eega.",
    unstable: "Ammayyuu tasgabbaa'aa jira. Yaa'ichi ni eega.",
    offline: "Sa'aatii kaameeraa malee. Kaameeraan interneetilleen hin jiru.",
    reconnecting: "Mirkaneessi furtuu dhaabbate. Irra deebi'aa jira.",
    reconnected: "Mirkaneessi furtuu deebi'eera.",
    stopped: "Kaameeraan cufameera.",
    sampleStopped: "Fakkeenya barreeffame dhaabbate. Kaameeraan cufaa ture.",
    blocked: "Meeshaan kun tajaajila kallattii banuu hin danda'u.",
    limited: "Hubannoon kallattii meeshaa kana irratti murtaa'aadha.",
    inconclusive: "Qophiin amma ifa miti. Kaameeraan cufaadha.",
    keyRejected: "Furtuun hin fudhatamne. Kaameeraan cufaadha.",
    credits: "Kirediitiin tajaajila kallattiif hin hafne. Sa'aatiin ammayyuu hojjeta.",
    configuration:
      "Mallattoonni jalqabuu hin dandeenye. Mallattoo hafuuraa qofa yaalaa, yookaan sa'aatii fayyadamaa.",
    cameraUnavailable:
      "Kaameeraan sun hin banamne. Qindaa'ina keessatti kan biraa filadhaa, yookaan sa'aatii fayyadamaa.",
    sessionError: "Tajaajilli kallattii dhaabbate. Sa'aatiin ammayyuu hojjeta.",
    sessionEnded:
      "Suuraan baay'ee suutaa waan turteef tajaajilli kallattii xumurameera. Qophooftanii irra deebi'aa jalqabaa. Sa'aatiin ammayyuu hojjeta.",
    prefsCleared: "Filannoon naannoo haqameera.",
    tideLabel: "Yaa'ii hafuuraa",
    breathingOnly: "Mallattoonni dhahannaa hin jalqabne. Mallattoo hafuuraa qofa.",
    limitedContinue:
      "Hubannoon kallattii asitti murtaa'aadha. Kaameeraan waan hayyamtaniif qofa banama.",
    keyPlaceholder: "Furtuu maxxansaa",
    noCameras: "Kaameeraan hin argamne. Sa'aatii fayyadamuu dandeessu.",
    defaultCamera: "Kaameeraa durtii",
    timerTitle: "Sa'aatii kaameeraa malee",
    liveTitle: "Gargaaraa kallattii",
    countdown: "Sirreeffamaa",
    disclosures: "Jalqabuu dura",
    skip: "Gara yaa'ichaa darbi",
    keyMissing: "Furtuu Presage qindaa'ina keessatti dabaladhaa. Furtuu malee kaameeraan cufaadha.",
    hintSpace: "Dhaabi yookaan itti fufi",
    hintMute: "Sagalee haalaa",
    hintReplay: "Fakkeenya barreeffame",
    hintLang: "Afaan itti aanu",
    hintEsc: "Tajaajila dhaabi",
    hintEscLive: "Tajaajila kaameeraa kallattii irratti Esc kaameeraa cufa.",
    shortcuts: "Qaxxaamura",
    statusVoiceOn: "Sagaleen haalaa banaadha.",
    statusVoiceOff: "Sagaleen haalaa cufaadha.",
    errorTitle: "Rakkoon tokko uumame",
    errorBody: "Fuulli kun rakkoo hin eegamne qabate. Irra deebi'ii fe'i. Kaameeraan cufaadha.",
    errorReload: "Irra deebi'ii fe'i",
    statusCamera: "Kaameeraa",
    statusTide: "Yaa'ii",
    statusReady: "Qophaa'e",
    statusLimited: "Murtaa'aa",
    statusBlocked: "Cufame",
    statusUnclear: "Ifa miti",
    statusOff: "Cufaadha",
    statusLocked: "Qabame",
    adultNotice: "Beeksisa ga'eessota 18+",
    adultConfirm: "Umuriin koo 18 yookaan isaa ol ta'uu nan mirkaneessa.",
    adultRequired: "Kaameeraan dura umurii keessan 18 yookaan isaa ol ta'uu mirkaneessaa.",
    sampleReplay: "Fakkeenya barreeffame",
    sampleReplayNote:
      "Sa'aatii appii keessatti barreeffame. Dubbisuu kaameeraa miti. Bu'aa SDK miti.",
    settlingLeft: "Sirreeffamaa, sekondii {n} hafe",
    signalRate: "Saffisa mallattoo",
    signalRateIdle: "Paakeetiin mallattoo ammatti hin jiru",
    signalRateNote:
      "Paakeetii safartuu SDK erge lakkaa'a. Saffisa fureemii kaameeraa miti. Paakeetiin yoo hin dhufne duwwaadha.",
    metricSlow: "Haaromsi safaraa suutaadha.",
    fileMetricSlow: "Haaromsi safaraa faayilii suutaadha. Kaameeraan cufaadha.",
    phaseChime: "Sagalee sararaa",
    talking: "Haasa'aa jiru",
    warmLeft: "{n}s",
    liveCamera: "Kaameera kallattii",
    livePin: "Kaameera kallattii",
    endedPin: "Tajaajilli xumurame",
    fileEndedPin: "Faayilli xumurame",
    centerFace: "Fuula keessan ifa laafaa gidduutti godhaa",
    breathLocked: "Mallattoon hafuuraa qabameera",
    breathLockedTrace: "Mallattoon hafuuraa ashaaraa laphee irraa qabameera.",
    breathLockedRate:
      "Saffisni hafuuraa tasgabbaa'eera. Ashaaraan laphee hin sirreessine, yaa'ichi saffisa sana hordofa.",
    paceFromTrace: "Ashaaraa laphee",
    paceFromRate: "Saffisa hafuuraa, ashaaraan hin sirreessine",
    audioPacer: "Sagalee gargaaraa",
    pacerOn: "Banaadha",
    pacerOff: "Cufaadha",
    stale: "Haaraa miti",
    cAdult: "Namoota 18 fi isaa oliif qofa.",
    cWellness: "Meeshaa tasgabbii hafuuraa of hubannootti. Murtoo fayyaatiif miti.",
    cLocal:
      "Fureemoonni kaameeraa meeshaa kanarratti qofa hojjetu. Hafuura, dha'annaa fi garaagarummaa dhahannaaf qofa. Ilaalchi yeroo kanaa yaadannoo qofa keessa jira, hin kuufamu.",
    cTelemetry: "Gabaasni itti fayyadamaa cufaadha. Viidiyoon duumessa hin seenu.",
    cStop: "Kaameera yeroo barbaaddanitti cufuu dandeessu. Esc yeruma sanatti cufa.",
    cModes:
      "Kaameera kallattii sensorii dubbisa. Viidiyoon SDK tti kennamee kaameeraan cufaadha. Fakkeenya barreeffame appii keessatti barreeffame. Galmee miti, bu'aa SDK mitis.",
    statusCues: "Sagalee haalaa ija malee",
    signalPaused: "Mallattoon kaameeraa dhaabateera. Saffisni tasgabbaa'ee itti fufa.",
    warmingUp: "Qophaa'aa jira",
    pulseWindow: "Dhahannaa 12s",
    breathWindow: "Hafuura 30s",
    hrvWindow: "HRV RMSSD 60s",
    tryCamera: "Kaameera irra deebi'ii yaali",
    resumed: "Yaa'ichi itti fufeera.",
    browserBanner:
      "Ilaalcha barreeffame sakata'aa. Kaameera kallattiif Electron furtuu Presage waliin jalqabsiisi. Fuulli kun galmee miti.",
    samplePin: "Fakkeenya barreeffame",
    scriptedValue: "Barreeffame, hin safaramin",
    fileAction: "Faayila viidiyoo taphachiisi",
    fileEmpty: "Faayilli viidiyoo ammatti hin jiru. Kaameeraan cufaadha, lakkoofsi hin guutamu.",
    fileNote:
      "Deeskitooppii qofa. NefasTide viidiyoo kana useFile tiin SDK tti kenna. Kaameeraan cufaadha. Faayilli yoo hin jirre SDK hin jalqabu, lakkoofsi hin guutamu.",
    filePath: "Faayila viidiyoo",
    fileBrowse: "Faayila viidiyoo filadhu",
    filePin: "Faayila viidiyoo",
    fileBadge: "Faayila viidiyoo",
    fileStarting: "SDK faayila banaa jira. Hanga ergiutti lakkoofsi hin jiru.",
    fileEnded: "Faayilli xumurameera. Lakkoofsa SDK erge qofa ni tura.",
    fileMissing: "Faayilli sun kompiitara kana irratti hin jiru. Lakkoofsi hin guutamne.",
    fileType: "Daandichi sun faayila viidiyoo SDK tti kennamu miti.",
    fileAgain: "Faayila irra deebi'ii taphachiisi",
    fileWaiting: "SDK eegaa jira. Wanti hin guutamne.",
    fileCamera: "Cufaadha. Galchi faayilaa.",
    fileValue: "Faayila SDK, kaameera miti",
    fileSignal: "Faayilli SDK eegaa jira. Kaameeraan cufaadha.",
    fileSessionError:
      "Tajaajilli faayilii dhaabbate. Kaameeraan cufaa ture. Sa'aatiin ammayyuu hojjeta.",
    fileSessionEnded:
      "Suuraan faayilii baay'ee suutaa waan turteef taphachiisni xumurame. Kaameeraan cufaa ture.",
    fileStopped: "Dhaabbate. Kaameeraan cufaa ture.",
    talkingOff: "Adda baasni haasaa hin jalqabne. Hafuura fi dhahannaan ammayyuu gaafatamu.",
    talkingGuardOff: "Haala hafuuraa qofa. Eegduun haasaa cufaadha, haasaan lakkoofsa hin dhaabu.",
    sdkStarting: "SDK jalqabaa jira. Lakkoofsi ammatti hin jiru.",
    sdkNote: "Yaadannoo SDK",
    summaryLabel: "Cuunfaa tajaajila SDK",
    summaryEmpty: "Cuunfaan SDK lakkoofsa tasgabbaa'aa hin qabu.",
    summaryFromSdk: "SDK irraa, hin barreeffamne",
    adultFile:
      "Umuriin keessan 18 yookaan isaa ol ta'uu mirkaneessaa. Faayilli viidiyoo kaameera hin banu.",
    fileSession:
      "Daandiin viidiyoo turtii kanaaf qofa tura. Kuusaa fuulaa keessatti hin barreeffamu.",
    sdkRead: "SDK fe'ame dubbisi",
    sdkCheck: "Qophii mirkaneessi",
    sdkHonest:
      "Sararoonni kun SDK kompiitara kana irratti fe'ame deebise. Lakkoofsa dhahannaa, hafuuraa yookaan dhahannaa garaagarummaa miti.",
    sdkVersion: "Gosa SDK",
    sdkDecoder: "Hiikkaa",
    sdkYes: "Jira",
    sdkNo: "Hin jiru",
    sdkCameras: "Kaameeroota gabaafame",
    sdkCamerasUnavailable: "Barbaanni kaameeraa kompiitara kana irratti hin deemne.",
    sdkCamerasNone: "0. Barbaanni deemee tokkollee hin gabaafne.",
    sdkCamerasHeld: "Kan hin tarreeffamne hamma 18 fi isaa oli ta'uu mirkaneessitanii kaameeraaf hayyamani.",
    sdkCodes: "Eenyummeessa mallattoo gaafatame",
    sdkDropped: "Eenyummeessa mallattoo dhiifame",
    sdkIdle: "Ammatti hin dubbifamne. Kun safartuu miti.",
    sdkMissing: "Paakkeejjiin SDK kompiitara kana irratti hin fe'amne.",
    sdkBusy: "SDK fe'ame dubbifamaa jira.",
    sdkReasonLabel: "Sababa SDK",
    sdkTelemetry: "Appiin kun telemetirii cufamee dabarsa.",
    sdkFilePace: "Fageenya taphachisaa faayilaa gaafatame, ms",
    sdkFileCap: "Daangaa dheerina faayilaa gaafatame, s",
    cFrames:
      "Fureemonni kaameeraa yaadannoo meeshaa kanaa qofa keessatti hojjetu. Hin kuufamu, hin ergamu.",
    cNetwork:
      "Telemetiriin cufaadha. Mirkaneessi furtuu fi safarri ammas TLS ttiin gara Presage deemu. Kun offline miti.",
    cStorage:
      "Afaan, dubbii, sagalee, sagalee haalaa fi kaameeraan yoo yaadataman qofa kuusaa fuulaa nefastide.prefs keessa jiru. Furtuun yaadatamte appii deeskitooppiitiin iccitomfamti, galmee sana keessatti hin barreeffamtu. Daandiin viidiyoo filatame yaadannoo turtii kanaa qofa. Seenaan hafuuraa hin kuufamu.",
    cDeletion:
      "Filannoo naannoo haqi kuusaa fuulaa fi furtuu iccitomfame yeroo tokkotti ni qulqulleessa. Galmeen fureemii hin jiru.",
    cSdkTelemetry: "SDK telemetirii cufamee ijaaramu.",
    cAi: "Tajaajilli filannoo alaa hin jiru. Gorsi appii kana keessatti barreffamee meeshaa kanatti dubbifama.",
    consentRequired: "Kaameeraan dura waggaa 18 yookaan isaa ol ta'uu kee mirkaneessi fi hayyami.",
    decoderMissing: "Hiikkaan safartuu hin jiru. Kaameeraan cufaadha.",
    savedKey: "Furtuun meeshaa kana irratti kuufameera. Kuusaa fuulaa keessatti hin barreeffamne.",
    keyStoreUnavailable: "Kompiitarri kun furtuu nagaan kuusuu hin danda'u. Hin kuufamne.",
    keyStays:
      "Furtuun turtii kanaaf sanduuqa kana keessa tura. Yaadannoon kuusaa deeskitooppii iccitomfame qofa.",
    showPreview: "Ilaalcha kaameeraa xiqqoo agarsiisi",
    previewWaiting: "Ilaalchi banaadha. Fireemii jalqabaa booda ni mul'ata. Hin kuufamu.",
  },
};

/**
 * @param {unknown} locale
 * @returns {Locale}
 */
export function normalizeLocale(locale) {
  if (locale === "am" || locale === "om" || locale === "en") return locale;
  return "en";
}

/**
 * @param {unknown} locale
 * @param {string} key
 * @returns {string}
 */
export function translate(locale, key) {
  const lang = normalizeLocale(locale);
  return COPY[lang][key] ?? COPY.en[key] ?? key;
}

/**
 * @param {unknown} locale
 * @param {unknown} seconds
 */
export function formatSettle(locale, seconds) {
  const n = Math.max(0, Math.round(Number(seconds)));
  const safe = Number.isFinite(n) ? n : 0;
  return translate(locale, "settlingLeft").replaceAll("{n}", String(safe));
}

/**
 * @param {unknown} locale
 * @param {unknown} seconds
 */
export function formatWarm(locale, seconds) {
  const n = Math.max(0, Math.round(Number(seconds)));
  const safe = Number.isFinite(n) ? n : 0;
  return translate(locale, "warmLeft").replaceAll("{n}", String(safe));
}

/**
 * @param {unknown} locale
 * @returns {string}
 */
export function speechLang(locale) {
  const lang = normalizeLocale(locale);
  if (lang === "am") return "am-ET";
  if (lang === "om") return "om-ET";
  return "en-US";
}

/**
 * @param {unknown} locale
 * @param {number} n
 * @returns {string}
 */
export function formatMark(locale, n) {
  return `${translate(locale, "breathMark")} ${n} / 3`;
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function asText(value) {
  if (value == null) return "";
  if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "object") {
    const named =
      /** @type {{ name?: unknown, code?: unknown }} */ (value).name ??
      /** @type {{ code?: unknown }} */ (value).code ??
      "";
    return String(named);
  }
  return "";
}

const VALIDATION_CUES = {
  0: "ready",
  1: "faceCamera",
  2: "onePerson",
  3: "faceCamera",
  4: "faceSize",
  5: "brighterLight",
  6: "softerLight",
  7: "chestVisible",
  10: "holdStill",
  11: "lowFps",
  12: "holdStill",
  13: "moveBack",
  14: "moveCloser",
  15: "faceLower",
  16: "faceHigher",
  17: "faceCamera",
};

/**
 * Pick a short coach line from a validation code and hint.
 * Returns a copy key, or null when there is nothing new to say.
 * @param {unknown} code
 * @param {unknown} hint
 * @returns {string | null}
 */
export function cueFromValidation(code, hint) {
  if ((code == null || code === "") && (hint == null || hint === "")) return null;
  const numeric =
    typeof code === "number"
      ? code
      : typeof code === "string" && /^\d+$/.test(code)
        ? Number(code)
        : null;
  if (numeric != null && Object.prototype.hasOwnProperty.call(VALIDATION_CUES, numeric)) {
    return VALIDATION_CUES[/** @type {keyof typeof VALIDATION_CUES} */ (numeric)];
  }
  if (code === "OK") return "ready";
  const blob = `${asText(code)} ${asText(hint)}`.toLowerCase();
  if (!blob.trim()) return null;
  if (/multiple/.test(blob)) return "onePerson";
  if (/no[_\s-]?face|face not|no face/.test(blob)) return "faceCamera";
  if (/too bright|harsh/.test(blob)) return "softerLight";
  if (/light|dark|illum|bright|exposure/.test(blob)) return "brighterLight";
  if (/too close|move back|step back/.test(blob)) return "moveBack";
  if (/closer|distance|too far|chest/.test(blob)) return "moveCloser";
  if (/frame|fps|slow/.test(blob)) return "lowFps";
  if (/motion|still|shake|hold|movement/.test(blob)) return "holdStill";
  if (/\bok\b|good|pass/.test(blob)) return "ready";
  return null;
}

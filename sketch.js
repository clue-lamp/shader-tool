let myShader;
let shiftSlider, densitySlider, speedSlider;
let fadeStartInnerSlider, fadeEndInnerSlider;
let fadeStartOuterSlider, fadeEndOuterSlider;
let lineStart = null;
let lineEnd = null;
let dragging = false;
let progress = 0;
let ringShiftProgress = 0;
let lastTime = 0;
let distanceMode = 0; // 0 = circle, 1 = line, 2 = path, 4 = metaballs
let pathCanvas, pathGraphics;
let showRawCanvas = false; // toggle between shader view and raw canvas view
let isSliderActive = false; // track if any slider is being interacted with
let paintTool = 'brush'; // 'brush', 'line', 'square', 'circle'
let paintStart = null; // starting point for line/square/circle
let paintInfoDiv; // HTML element for paint info
let metaballs = []; // array to store metaball objects
let metaballCanvas; // canvas for metaball rendering
let isNegativeMode = false; // toggle between positive and negative drawing
let fpsDiv; // HTML element for FPS display
let metaballSize = 50; // current metaball size for preview
let metaballBlurImage; // pre-rendered blurry circle for optimization
let metaballThreshold = 0.3; // threshold for metaball effect
let showUI = true; // track UI visibility
let storedSliderValues = {}; // store slider values when UI is hidden

// Sound input variables
let mic; // microphone input
let soundSensitivitySlider; // slider to control how much sound affects progress
let soundLevelBar; // HTML element to display sound level
let soundLevel = 0; // current sound level (0-1)
let isAudioInitialized = false; // track if audio has been initialized

function keyPressed() {
  if (key === '1') {
    distanceMode = 0;
    updateSliderVisibility();
  }
  if (key === '2') {
    distanceMode = 1;
    updateSliderVisibility();
  }
  if (key === '3') {
    distanceMode = 2;
    pathCanvas.clear();
    pathGraphics.clear();
    updateSliderVisibility();
  }
  if (key === '4') {
    distanceMode = 3;
    initMetaballs();
    updateSliderVisibility();
  }
  if (key === 'c' || key === 'C') {
    showRawCanvas = !showRawCanvas;
  }
  if (key === 'f' || key === 'F') {
    showUI = !showUI;
    
    if (showUI) {
      // Show UI - restore stored values
      document.body.classList.remove('ui-hidden');
      restoreSliderValues();
    } else {
      // Hide UI - store current values
      storeSliderValues();
      document.body.classList.add('ui-hidden');
    }
    
    updateSliderVisibility(); // Update slider visibility when UI is toggled
  }
  if (key === 'a' || key === 'A') {
    // Initialize audio input
    initAudio();
  }
  if (key === 'm' || key === 'M') {
    // Show microphone selection dialog
    showMicrophoneSelection();
  }
  if (key === 't' || key === 'T') {
    // Test audio input directly
    testAudioInput();
  }
  if (key === 'r' || key === 'R') {
    // Reinitialize audio input with user interaction
    reinitializeAudio();
  }
  if (key === 'n' || key === 'N') {
    // Test minimal audio setup
    testMinimalAudio();
  }
  if (key === 'd' || key === 'D') {
    // Initialize direct audio API
    initDirectAudio();
  }
  // Paint tools (only in paint mode)
  if (distanceMode === 2) {
    if (key === 'b' || key === 'B') paintTool = 'brush';
    if (key === 'l' || key === 'L') paintTool = 'line';
    if (key === 's' || key === 'S') paintTool = 'square';
    if (key === 'o' || key === 'O') paintTool = 'circle';
    if (key === 'n' || key === 'N') isNegativeMode = !isNegativeMode;
  }
}

function preload() {
  myShader = loadShader('shader.vert', 'shader.frag');
  myFont = loadFont('Roboto-Regular.ttf');
}

// Initialize audio input
function initAudio() {
  if (!isAudioInitialized) {
    try {
      // Check if p5.AudioIn is available
      if (typeof p5.AudioIn === 'undefined') {
        console.error('p5.AudioIn not available. Make sure p5.sound library is loaded.');
        return;
      }
      
      // Create audio input - simplified like the working example
      mic = new p5.AudioIn();
      mic.start();
      
      console.log('Audio input started successfully');
      isAudioInitialized = true;
      
      // Test the microphone immediately
      setTimeout(() => {
        let testLevel = mic.getLevel();
        console.log('Initial sound level test:', testLevel);
      }, 100);
      
    } catch (error) {
      console.error('Error initializing audio:', error);
      // Show user-friendly error message
      if (soundLevelBar) {
        soundLevelBar.html('<div style="color: #ff6b6b;">Audio input not available.</div>');
      }
    }
  }
}

// Get current sound level from microphone
function getSoundLevel() {
  // Try p5.js audio first
  if (mic && isAudioInitialized) {
    try {
      // Get the current volume level (0-1) - exactly like the working example
      let level = mic.getLevel();
      
      // Alternative method: try using amplitude directly
      let altLevel = 0;
      if (mic.amplitude) {
        altLevel = mic.amplitude.getLevel();
      }
      
      // Debug: log sound level occasionally
      if (frameCount % 60 === 0) { // Log every 60 frames (about once per second)
        console.log('Raw sound level:', level, 'Alt level:', altLevel, 'Smoothed:', soundLevel);
      }
      
      // Use the higher of the two levels
      let finalLevel = Math.max(level, altLevel);
      
      // Apply some smoothing to the sound level
      soundLevel = soundLevel * 0.8 + finalLevel * 0.2;
      return soundLevel;
    } catch (error) {
      console.error('Error getting sound level:', error);
    }
  }
  
  // Fallback to direct Web Audio API if p5.js fails
  if (directAnalyser) {
    try {
      let directLevel = getDirectSoundLevel();
      
      // Debug: log direct audio level occasionally
      if (frameCount % 60 === 0) {
        console.log('Direct audio level:', directLevel);
      }
      
      // Apply smoothing to direct audio level
      soundLevel = soundLevel * 0.8 + directLevel * 0.2;
      return soundLevel;
    } catch (error) {
      console.error('Error getting direct sound level:', error);
    }
  }
  
  return soundLevel;
}

// Show microphone selection dialog
function showMicrophoneSelection() {
  if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
    navigator.mediaDevices.enumerateDevices()
      .then(devices => {
        let audioInputs = devices.filter(device => device.kind === 'audioinput');
        console.log('Available audio input devices:');
        audioInputs.forEach((device, index) => {
          console.log(`${index + 1}. ${device.label || `Microphone ${index + 1}`} (${device.deviceId})`);
        });
        
        if (audioInputs.length === 0) {
          console.log('No audio input devices found');
        } else if (audioInputs.length === 1) {
          console.log('Only one microphone found - this should be the default');
        } else {
          console.log('Multiple microphones found. The browser should use the default one.');
          console.log('To change the default microphone:');
          console.log('1. Click the lock icon in your browser address bar');
          console.log('2. Find microphone settings');
          console.log('3. Select your preferred microphone');
        }
      })
      .catch(err => {
        console.error('Error enumerating devices:', err);
      });
  } else {
    console.log('Device enumeration not supported in this browser');
  }
}

// Test audio input directly like the working example
function testAudioInput() {
  console.log('=== AUDIO INPUT TEST ===');
  console.log('mic object:', mic);
  console.log('isAudioInitialized:', isAudioInitialized);
  
  if (mic && isAudioInitialized) {
    let level = mic.getLevel();
    console.log('Direct mic.getLevel():', level);
    
    // Test alternative method
    if (mic.amplitude) {
      let altLevel = mic.amplitude.getLevel();
      console.log('Direct mic.amplitude.getLevel():', altLevel);
    }
    
    // Test creating a fresh audio input like the working example
    try {
      let testMic = new p5.AudioIn();
      testMic.start();
      setTimeout(() => {
        let freshLevel = testMic.getLevel();
        console.log('Fresh mic.getLevel():', freshLevel);
      }, 100);
    } catch (e) {
      console.log('Fresh mic test failed:', e);
    }
    
    // Test multiple readings
    for (let i = 0; i < 5; i++) {
      setTimeout(() => {
        let testLevel = mic.getLevel();
        console.log(`Test ${i + 1}: ${testLevel}`);
      }, i * 200);
    }
  } else {
    console.log('Microphone not initialized');
  }
  
  console.log('=== END TEST ===');
}

// Reinitialize audio input with user interaction
function reinitializeAudio() {
  console.log('=== REINITIALIZING AUDIO ===');
  
  // Stop existing audio input
  if (mic) {
    try {
      mic.stop();
    } catch (e) {
      console.log('Error stopping mic:', e);
    }
  }
  
  // Reset state
  isAudioInitialized = false;
  mic = null;
  
  // Create fresh audio input like the working example
  try {
    mic = new p5.AudioIn();
    mic.start();
    isAudioInitialized = true;
    console.log('Audio reinitialized successfully');
    
    // Test immediately
    setTimeout(() => {
      let level = mic.getLevel();
      console.log('Reinit test level:', level);
    }, 100);
    
  } catch (error) {
    console.error('Audio reinitialization failed:', error);
  }
  
  console.log('=== END REINIT ===');
}

// Test with minimal setup like the working example
function testMinimalAudio() {
  console.log('=== MINIMAL AUDIO TEST ===');
  
  // Create a minimal canvas like the working example
  let testCanvas = createCanvas(400, 400);
  testCanvas.position(10, 10);
  
  // Create audio input exactly like the working example
  let testMic = new p5.AudioIn();
  testMic.start();
  
  // Test the audio input
  setTimeout(() => {
    let level = testMic.getLevel();
    console.log('Minimal test level:', level);
    
    // Draw a simple test like the working example
    background(220);
    fill(255, 0, 0);
    ellipse(200, 200, 50 + level * 100, 50 + level * 100);
    
    // Stop the test after a few seconds
    setTimeout(() => {
      testMic.stop();
      removeCanvas(testCanvas);
      console.log('Minimal test completed');
    }, 3000);
    
  }, 100);
  
  console.log('=== END MINIMAL TEST ===');
}

// Alternative audio input using Web Audio API directly
let directAudioContext = null;
let directAnalyser = null;
let directSource = null;
let directDataArray = null;

function initDirectAudio() {
  console.log('=== INITIALIZING DIRECT AUDIO ===');
  
  try {
    // Create audio context directly
    directAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    
    // Get microphone stream
    navigator.mediaDevices.getUserMedia({ audio: true })
      .then(stream => {
        // Create analyser node
        directAnalyser = directAudioContext.createAnalyser();
        directAnalyser.fftSize = 256;
        
        // Create source from stream
        directSource = directAudioContext.createMediaStreamSource(stream);
        directSource.connect(directAnalyser);
        
        // Create data array
        directDataArray = new Uint8Array(directAnalyser.frequencyBinCount);
        
        console.log('Direct audio initialized successfully');
      })
      .catch(err => {
        console.error('Direct audio initialization failed:', err);
      });
      
  } catch (error) {
    console.error('Error creating direct audio context:', error);
  }
}

function getDirectSoundLevel() {
  if (directAnalyser && directDataArray) {
    try {
      // Get frequency data
      directAnalyser.getByteFrequencyData(directDataArray);
      
      // Calculate average volume
      let sum = 0;
      for (let i = 0; i < directDataArray.length; i++) {
        sum += directDataArray[i];
      }
      let average = sum / directDataArray.length;
      
      // Convert to 0-1 range
      let level = average / 255;
      
      return level;
    } catch (error) {
      console.error('Error getting direct sound level:', error);
      return 0;
    }
  }
  return 0;
}

function setup() {
  // Initialize audio BEFORE creating the WEBGL canvas
  try {
    mic = new p5.AudioIn();
    mic.start();
    isAudioInitialized = true;
    console.log('Audio input initialized BEFORE canvas creation');
  } catch (error) {
    console.log('Audio initialization before canvas failed:', error);
  }
  
  createCanvas(windowWidth, windowHeight, WEBGL);
  textFont(myFont);
  textSize(16);
  fill(255);
  noStroke();
  frameRate(120);
  
  // Prevent default touch behaviors for better mobile experience
  document.addEventListener('touchstart', function(e) {
    e.preventDefault();
  }, { passive: false });
  
  document.addEventListener('touchmove', function(e) {
    e.preventDefault();
  }, { passive: false });
  
  // Add CSS for hiding sliders
  let style = document.createElement('style');
  style.textContent = `
    .slider-hidden {
      display: none !important;
      visibility: hidden !important;
    }
    .ui-hidden div {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    .ui-hidden input[type="range"] {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
    .ui-hidden .p5-slider {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  `;
  document.head.appendChild(style);

  let y = 10;
  shiftSlider = createLabeledSlider('Shift', 0.0, 5.0, 1.0, 0.01, y); y += 30;
  densitySlider = createLabeledSlider('Density', 1.0, 10.0, 3.8, 0.1, y); y += 30;
  channelNoiseSpeed = createLabeledSlider('Channel Speed', 0.0, 1.0, 0.2, 0.01, y); y += 30;
  ringShiftSpeedSlider = createLabeledSlider('Ring Shift Speed', 0.0, 10.0, 0.1, 0.01, y); y += 30;
  shiftAmountSlider = createLabeledSlider('Ring Shift Power', 0.0, 2.0, 0.5, 0.01, y); y += 50;
  fadeStartInnerSlider = createLabeledSlider('Fade Start Inner', 0.0, 0.8, 0.0, 0.01, y); y += 30;
  fadeEndInnerSlider = createLabeledSlider('Fade End Inner', 0.0, 0.8, 0.1, 0.01, y); y += 30;
  fadeStartOuterSlider = createLabeledSlider('Fade Start Outer', 0.5, 1.0, 0.85, 0.01, y); y += 30;
  fadeEndOuterSlider = createLabeledSlider('Fade End Outer', 0.5, 1.0, 1.0, 0.01, y); y += 50

  brushSizeSlider = createLabeledSlider('Brush Size', 1, 300, 100, 1, y); y += 30;
  blurAmountSlider = createLabeledSlider('Blur Amount', 0, 100, 30, 1, y); y += 50;
  
  // Lava mode specific sliders
  metaballThresholdSlider = createLabeledSlider('Lava Threshold', 0.0, 1.0, 0.3, 0.05, y); y += 30;
  metaballSpeedSlider = createLabeledSlider('Lava Speed', 0.0, 1.0, 0.1, 0.05, y); y += 30;
  metaballStrokeSlider = createLabeledSlider('Lava Stroke', 0, 50, 0, 1, y); y += 30;
  
  // Sound input slider
  soundSensitivitySlider = createLabeledSlider('Sound Sensitivity', 0.0, 5.0, 1.0, 0.1, y); y += 30;
  
  // Initially hide lava sliders (with safety checks)
  if (metaballThresholdSlider && metaballThresholdSlider.parent() && metaballThresholdSlider.parent().elt) {
    metaballThresholdSlider.parent().elt.style.display = 'none';
  }
  if (metaballSpeedSlider && metaballSpeedSlider.parent() && metaballSpeedSlider.parent().elt) {
    metaballSpeedSlider.parent().elt.style.display = 'none';
  }
  if (metaballStrokeSlider && metaballStrokeSlider.parent() && metaballStrokeSlider.parent().elt) {
    metaballStrokeSlider.parent().elt.style.display = 'none';
  }

  pathCanvas = createGraphics(width, height);
  pathCanvas.pixelDensity(1);
  pathCanvas.clear();
  pathGraphics = createGraphics(width, height);
  pathGraphics.pixelDensity(1);
  pathGraphics.clear();

  // Create metaball canvas (full screen)
  metaballCanvas = createGraphics(width, height);
  metaballCanvas.pixelDensity(1);

  // Create paint info display
  paintInfoDiv = createDiv('').position(width - 260, 10).style('background-color', 'rgba(0,0,0,0.7)').style('color', 'white').style('padding', '10px').style('font-family', 'monospace').style('font-size', '14px').style('border-radius', '5px');

  // Create FPS display
  fpsDiv = createDiv('').position(width - 80, height - 30).style('background-color', 'rgba(0,0,0,0.7)').style('color', 'white').style('padding', '5px').style('font-family', 'monospace').style('font-size', '12px').style('border-radius', '3px');
  
  // Create mode selector display
  modeSelectorDiv = createDiv('').position(10, height - 30).style('background-color', 'rgba(0,0,0,0.7)').style('color', 'white').style('padding', '5px').style('font-family', 'monospace').style('font-size', '12px').style('border-radius', '3px');

  // Create sound level bar
  soundLevelBar = createDiv('').position(width - 200, height - 80).style('background-color', 'rgba(0,0,0,0.7)').style('color', 'white').style('padding', '10px').style('font-family', 'monospace').style('font-size', '12px').style('border-radius', '5px').style('width', '180px');

  // Audio already initialized before canvas creation
  console.log('Setup complete - audio should be ready');
  
  // Make initAudio globally accessible for onclick handler
  window.initAudio = initAudio;

  lastTime = millis() / 1000;
}

function draw() {
  // Update shader parameters even when sliders are active
  // but skip the main rendering loop to prevent interference
  
  if (lineStart && lineEnd) {
    let start = [(lineStart[0] / width) * 2.0 - 1.0, -((lineStart[1] / height) * 2.0 - 1.0)];
    let end = [(lineEnd[0] / width) * 2.0 - 1.0, -((lineEnd[1] / height) * 2.0 - 1.0)];
    myShader.setUniform("lineStart", start);
    myShader.setUniform("lineEnd", end);
  }

  let now = millis() / 1000;
  let dt = now - lastTime;
  lastTime = now;
  
  // Get current sound level
  let currentSoundLevel = getSoundLevel();
  
  // Calculate sound-based progress increase
  let soundProgressIncrease = 0;
  if (showUI && soundSensitivitySlider) {
    soundProgressIncrease = currentSoundLevel * soundSensitivitySlider.value() * dt;
  } else if (!showUI) {
    soundProgressIncrease = currentSoundLevel * (storedSliderValues.soundSensitivity || 1.0) * dt;
  }
  
  // Use stored values when UI is hidden, current values when visible
  if (showUI) {
    progress += dt * channelNoiseSpeed.value() + soundProgressIncrease;
    ringShiftProgress += dt * ringShiftSpeedSlider.value();
  } else {
    progress += dt * (storedSliderValues.channelNoiseSpeed || 0.2) + soundProgressIncrease;
    ringShiftProgress += dt * (storedSliderValues.ringShiftSpeed || 0.1);
  }

  // Update shader parameters (always, even when sliders are active)
  if (distanceMode === 2) {
    pathGraphics.clear();
    pathGraphics.image(pathCanvas, 0, 0);
    pathGraphics.filter(BLUR, blurAmountSlider.value());
    myShader.setUniform("pathTexture", pathGraphics);
  } else if (distanceMode === 3) {
    // Update metaball positions and render them
    updateMetaballs();
    
    // No border needed for full screen canvas
    

    
    // Set metaball canvas as shader texture
    myShader.setUniform("pathTexture", metaballCanvas);
  }

  // Skip rendering if sliders are active to prevent interference
  if (isSliderActive) {
    return;
  }

  // Check if we should show raw canvas instead of shader
  if (showRawCanvas && distanceMode === 2) {
    // Show the raw canvas for paint mode
    resetShader();
    camera();
    background(0); // Clear to black background
    image(pathCanvas, -width/2, -height/2, width, height);
  } else if (distanceMode === 3) {
    // Show shader view for lava mode (with option to toggle to raw)
    if (showRawCanvas) {
      // Show raw metaball canvas
      resetShader();
      camera();
      background(0); // Clear to black background
      // Display full screen metaball canvas
      image(metaballCanvas, -width/2, -height/2, width, height);
    } else {
      // Show shader view (default)
      shader(myShader);
      myShader.setUniform("resolution", [width, height]);
      myShader.setUniform("progress", progress);
      myShader.setUniform("ringShiftProgress", ringShiftProgress);
      // Use stored values when UI is hidden, current values when visible
      if (showUI) {
        myShader.setUniform("shift", shiftSlider.value());
        myShader.setUniform("density", densitySlider.value());
        myShader.setUniform("shiftSpeed", ringShiftSpeedSlider.value());
        myShader.setUniform("shiftAmount", shiftAmountSlider.value());
        myShader.setUniform("fadeStartInner", fadeStartInnerSlider.value());
        myShader.setUniform("fadeEndInner", fadeEndInnerSlider.value());
        myShader.setUniform("fadeStartOuter", fadeStartOuterSlider.value());
        myShader.setUniform("fadeEndOuter", fadeEndOuterSlider.value());
      } else {
        // Use stored values when UI is hidden
        myShader.setUniform("shift", storedSliderValues.shift || 1.0);
        myShader.setUniform("density", storedSliderValues.density || 3.8);
        myShader.setUniform("shiftSpeed", storedSliderValues.ringShiftSpeed || 0.1);
        myShader.setUniform("shiftAmount", storedSliderValues.shiftAmount || 0.5);
        myShader.setUniform("fadeStartInner", storedSliderValues.fadeStartInner || 0.0);
        myShader.setUniform("fadeEndInner", storedSliderValues.fadeEndInner || 0.1);
        myShader.setUniform("fadeStartOuter", storedSliderValues.fadeStartOuter || 0.85);
        myShader.setUniform("fadeEndOuter", storedSliderValues.fadeEndOuter || 1.0);
      }
      myShader.setUniform("distanceMode", distanceMode);

      beginShape();
      vertex(-1, -1, 0, 0, 0);
      vertex(1, -1, 0, 1, 0);
      vertex(1, 1, 0, 1, 1);
      vertex(-1, 1, 0, 0, 1);
      endShape(CLOSE);

      resetShader();
      camera();
    }
  } else {
    // Show the shader view
    shader(myShader);
    myShader.setUniform("resolution", [width, height]);
    myShader.setUniform("progress", progress);
    myShader.setUniform("ringShiftProgress", ringShiftProgress);
          // Use stored values when UI is hidden, current values when visible
      if (showUI) {
        myShader.setUniform("shift", shiftSlider.value());
        myShader.setUniform("density", densitySlider.value());
        myShader.setUniform("shiftSpeed", ringShiftSpeedSlider.value());
        myShader.setUniform("shiftAmount", shiftAmountSlider.value());
        myShader.setUniform("fadeStartInner", fadeStartInnerSlider.value());
        myShader.setUniform("fadeEndInner", fadeEndInnerSlider.value());
        myShader.setUniform("fadeStartOuter", fadeStartOuterSlider.value());
        myShader.setUniform("fadeEndOuter", fadeEndOuterSlider.value());
      } else {
        // Use stored values when UI is hidden
        myShader.setUniform("shift", storedSliderValues.shift || 1.0);
        myShader.setUniform("density", storedSliderValues.density || 3.8);
        myShader.setUniform("shiftSpeed", storedSliderValues.ringShiftSpeed || 0.1);
        myShader.setUniform("shiftAmount", storedSliderValues.shiftAmount || 0.5);
        myShader.setUniform("fadeStartInner", storedSliderValues.fadeStartInner || 0.0);
        myShader.setUniform("fadeEndInner", storedSliderValues.fadeEndInner || 0.1);
        myShader.setUniform("fadeStartOuter", storedSliderValues.fadeStartOuter || 0.85);
        myShader.setUniform("fadeEndOuter", storedSliderValues.fadeEndOuter || 1.0);
      }
    myShader.setUniform("distanceMode", distanceMode);

    beginShape();
    vertex(-1, -1, 0, 0, 0);
    vertex(1, -1, 0, 1, 0);
    vertex(1, 1, 0, 1, 1);
    vertex(-1, 1, 0, 0, 1);
    endShape(CLOSE);

    resetShader();
    camera();
  }
  
  // Update UI elements only if UI is visible
  if (showUI) {
    // Show all main sliders first
    showAllSliders();
    
    // Update paint info display
    if (distanceMode === 0) {
      updateModeInfo();
    } else if (distanceMode === 2) {
      updatePaintInfo();
      drawBrushPreview();
    } else if (distanceMode === 3) {
      updateMetaballInfo();
      drawMetaballPreview();
    } else {
      paintInfoDiv.hide();
    }
    
    // Update FPS display
    updateFPS();
    
    // Update mode selector display
    updateModeSelector();
    
    // Update sound level bar
    updateSoundLevelBar();
    
    // Update slider visibility based on current mode
    updateSliderVisibility();
  } else {
    // Hide all UI elements when UI is hidden
    paintInfoDiv.hide();
    fpsDiv.hide();
    modeSelectorDiv.hide();
    soundLevelBar.hide();
    
    // Hide all sliders when UI is hidden
    hideAllSliders();
    
    console.log('UI hidden, sliders should be hidden'); // Debug log
  }
  
  // Apply threshold filter at the very end for lava mode (like BASE_METABALLS)
  // Removed threshold filter to allow shader gradients to work
  // if (distanceMode === 3) {
  //   filter(THRESHOLD, metaballThresholdSlider.value());
  // }
}

function createLabeledSlider(labelText, min, max, defaultVal, step, yPos) {
  const container = createDiv().position(10, yPos).style('width', '300px').style('margin-bottom', '10px');
  
  // Create slider with custom styling
  const slider = createSlider(min, max, defaultVal, step).parent(container);
  slider.class('slider');
  
  // Create label overlay centered on slider
  const label = createDiv(labelText + ' ' + nf(defaultVal, 1, 2))
    .parent(container)
    .style('position', 'absolute')
    .style('top', '50%')
    .style('left', '50%')
    .style('transform', 'translate(-50%, -50%)')
    .style('color', 'white')
    .style('font-family', 'monospace')
    .style('font-size', '12px')
    .style('pointer-events', 'none')
    .style('z-index', '10')
    .style('text-align', 'center')
    .style('white-space', 'nowrap')
    .style('overflow', 'hidden')
    .style('text-overflow', 'ellipsis');
  
  // Update label when slider changes (both while dragging and on release)
  slider.input(() => {
    label.html(labelText + ' ' + nf(slider.value(), 1, 2));
  });
  
  slider.changed(() => {
    label.html(labelText + ' ' + nf(slider.value(), 1, 2));
  });
  
  // Add event listeners to track slider interactions
  slider.mousePressed(() => { isSliderActive = true; });
  slider.mouseReleased(() => { isSliderActive = false; });
  slider.touchStarted(() => { isSliderActive = true; });
  slider.touchEnded(() => { isSliderActive = false; });
  
  return slider;
}

function mousePressed() {
  if (isSliderActive) return; // Don't handle mouse events when sliders are active
  
  if (distanceMode === 2 && paintTool !== 'brush') {
    // Start drawing line/square/circle
    paintStart = [mouseX, mouseY];
    dragging = true;
  } else if (distanceMode === 3) {
    if (mouseButton === RIGHT) {
      // Remove metaball on right-click
      if (metaballs.length > 1) {
        metaballs.splice(0, 1);
      }
    } else {
      // Add metaball on left-click with current brush size
      metaballSize = brushSizeSlider.value(); // Use brush size for metaballs
      
      // Convert mouse coordinates to metaball canvas coordinates (full screen)
      let metaballX = mouseX;
      let metaballY = mouseY;
      
      // Ensure coordinates are within the full screen bounds
      metaballX = constrain(metaballX, 0, width);
      metaballY = constrain(metaballY, 0, height);
      
      metaballs.push({
        x: metaballX,
        y: metaballY,
        nx: random(100),
        ny: random(100),
        size: metaballSize
      });
      

    }
  } else if (!dragging) {
    lineStart = [mouseX, mouseY];
    dragging = true;
  }
}

function mouseReleased() {
  if (isSliderActive) return; // Don't handle mouse events when sliders are active
  
  if (dragging) {
    if (distanceMode === 2 && paintStart && paintTool !== 'brush') {
      // Finish drawing line/square/circle
      drawShape(paintStart[0], paintStart[1], mouseX, mouseY, paintTool);
      paintStart = null;
    } else {
      lineEnd = [mouseX, mouseY];
    }
    dragging = false;
  }
}

function mouseDragged() {
  if (distanceMode === 2 && paintTool === 'brush' && !isSliderActive) {
    if (isNegativeMode) {
      pathCanvas.stroke(0); // Black for negative drawing
    } else {
      pathCanvas.stroke(255); // White for positive drawing
    }
    pathCanvas.strokeWeight(brushSizeSlider.value());
    pathCanvas.line(pmouseX, pmouseY, mouseX, mouseY);
  }
}

function mouseWheel(event) {
  if (distanceMode === 2) {
    // Change brush size with mouse wheel (inverted direction)
    let currentSize = brushSizeSlider.value();
    let newSize = currentSize + (event.delta > 0 ? -5 : 5);
    newSize = constrain(newSize, 1, 300); // Keep within slider bounds
    brushSizeSlider.value(newSize);
  } else if (distanceMode === 3) {
    // Change metaball size with mouse wheel (inverted direction) - use brush size slider
    let newSize = brushSizeSlider.value() + (event.delta > 0 ? -5 : 5);
    // Limit size to prevent crashes (max 150)
    newSize = constrain(newSize, 1, 300);
    brushSizeSlider.value(newSize);
    metaballSize = brushSizeSlider.value(); // Use brush size for metaballs
  }
}

function drawShape(x1, y1, x2, y2, tool) {
  if (isNegativeMode) {
    pathCanvas.stroke(0); // Black for negative drawing
  } else {
    pathCanvas.stroke(255); // White for positive drawing
  }
  pathCanvas.strokeWeight(brushSizeSlider.value());
  pathCanvas.noFill();
  
  if (tool === 'line') {
    pathCanvas.line(x1, y1, x2, y2);
  } else if (tool === 'square') {
    let w = x2 - x1;
    let h = y2 - y1;
    pathCanvas.rect(x1, y1, w, h);
  } else if (tool === 'circle') {
    let diameter = dist(x1, y1, x2, y2);
    pathCanvas.circle(x1, y1, diameter);
  }
}

function updatePaintInfo() {
  paintInfoDiv.show();
  let infoText = `
    <strong>PAINT MODE INFO:</strong><br>
    Tool: ${paintTool.toUpperCase()}<br>
    Mode: ${isNegativeMode ? "NEGATIVE" : "POSITIVE"}<br>
    Brush Size: ${brushSizeSlider.value()}<br>
    Blur Amount: ${blurAmountSlider.value()}<br>
    View: ${showRawCanvas ? "RAW" : "SHADER"}<br><br>
    <strong>SHORTCUTS:</strong><br>
    B - Brush | L - Line<br>
    S - Square | O - Circle<br>
    N - Toggle Negative Mode<br>
    C - Toggle view<br>
    Mouse Wheel - Brush Size
  `;
  paintInfoDiv.html(infoText);
}

function initMetaballs() {
  metaballs = [];
  // Start with 0 metaballs - user will add them manually
}

function updateMetaballs() {
  // Clear the canvas completely
  metaballCanvas.clear();
  metaballCanvas.background(0, 0, 0, 0);
  
  // If no metaballs, just return
  if (metaballs.length === 0) {
    return;
  }
  
  // Update metaball positions with Perlin noise movement
  let speedMultiplier = metaballSpeedSlider ? metaballSpeedSlider.value() : 1.0;
  
  for (let ball of metaballs) {
    // Safety check - ensure ball has required properties
    if (!ball || typeof ball.x === 'undefined' || typeof ball.y === 'undefined') {
      continue;
    }
    
    // Use Perlin noise for organic movement with speed multiplier
    ball.x += map(noise(ball.nx || 0), 0, 1, -2, 2) * speedMultiplier;
    ball.y += map(noise(ball.ny || 0), 0, 1, -2, 2) * speedMultiplier;
    
    ball.nx = (ball.nx || 0) + 0.01;
    ball.ny = (ball.ny || 0) + 0.01;
    
    // Wrap around edges - use ball's individual size
    let size = ball.size || 50; // Default size if missing
    if (ball.x < -size/2) ball.x = width + size/2;
    if (ball.x > width + size/2) ball.x = -size/2;
    if (ball.y < -size/2) ball.y = height + size/2;
    if (ball.y > height + size/2) ball.y = -size/2;
  }
  
  // Draw all metaballs as white circles using brush size
  let strokeWidth = metaballStrokeSlider ? metaballStrokeSlider.value() : 0;
  
  if (strokeWidth > 0) {
    // Draw stroked circles
    metaballCanvas.noFill();
    metaballCanvas.stroke(255);
    metaballCanvas.strokeWeight(strokeWidth);
  } else {
    // Draw filled circles
    metaballCanvas.fill(255);
    metaballCanvas.noStroke();
  }
  
  for (let ball of metaballs) {
    // Safety check before drawing
    if (ball && typeof ball.x === 'number' && typeof ball.y === 'number' && typeof ball.size === 'number') {
      metaballCanvas.circle(ball.x, ball.y, ball.size);
    }
  }

  // Step 1: Apply minimal blur to create soft edges (much smaller blur for better threshold)
  metaballCanvas.filter(BLUR, blurAmountSlider.value());
  
  // Step 2: Apply threshold to create sharp metaball boundaries
  let thresholdValue = metaballThresholdSlider ? metaballThresholdSlider.value() : 0.3;
  // Use a higher threshold value for more dramatic effect
  metaballCanvas.filter(THRESHOLD, 0.8);
  
  // Step 3: Apply blur again to smooth the thresholded edges
  metaballCanvas.filter(BLUR, blurAmountSlider.value() / 2);
  
  // Step 4: Set color mode and blend mode like BASE_METABALLS
  metaballCanvas.blendMode(ADD);
  metaballCanvas.colorMode(HSB);
}

function updateModeInfo() {
  paintInfoDiv.show();
  let infoText = `
    <strong>SHADER MODES:</strong><br>
    Current: Circle Mode<br><br>
    <strong>AVAILABLE MODES:</strong><br>
    1 - Circle Mode<br>
    2 - Line Mode<br>
    3 - Paint Mode<br>
    4 - Metaball Mode<br><br>
    <strong>GENERAL CONTROLS:</strong><br>
    C - Toggle raw/shader view<br>
    A - Initialize audio input<br>
    M - Show microphone devices<br>
    T - Test audio input<br>
    R - Reinitialize audio<br>
    N - Test minimal audio<br>
    Adjust sliders for effects<br><br>
    <strong>SOUND INPUT:</strong><br>
    Use "Sound Sensitivity" slider<br>
    to control audio reactivity
  `;
  paintInfoDiv.html(infoText);
}

function updateFPS() {
  fpsDiv.show();
  fpsDiv.html('FPS: ' + Math.round(frameRate()));
}

function updateModeSelector() {
  modeSelectorDiv.show();
  let modeNames = ['Circle', 'Line', 'Paint', 'Lava'];
  let currentMode = modeNames[distanceMode] || 'Unknown';
  let modeNumber = distanceMode + 1;
  modeSelectorDiv.html('Mode: ' + modeNumber + ' (' + currentMode + ') | Press 1-4 to switch');
}

function updateSoundLevelBar() {
  if (soundLevelBar) {
    soundLevelBar.show();
    
    if (!isAudioInitialized) {
      // Show status when audio is not initialized
      let barHTML = `
        <div style="margin-bottom: 5px; font-weight: bold;">Sound Level</div>
        <div style="background: #333; width: 160px; height: 20px; border-radius: 3px; display: flex; align-items: center; justify-content: center; cursor: pointer;" onclick="initAudio()">
          <span style="color: #888; font-size: 12px;">Click to enable audio</span>
        </div>
        <div style="margin-top: 5px; font-size: 10px; color: #888;">
          Audio input not active | Press 'A' or click above
        </div>
      `;
      soundLevelBar.html(barHTML);
      return;
    }
    
    // Create a visual bar for sound level
    let barWidth = 160;
    let barHeight = 20;
    let fillWidth = soundLevel * barWidth;
    
    // Create HTML for the sound level bar
    let barHTML = `
      <div style="margin-bottom: 5px; font-weight: bold;">Sound Level</div>
      <div style="background: #333; width: ${barWidth}px; height: ${barHeight}px; border-radius: 3px; overflow: hidden;">
        <div style="background: linear-gradient(90deg, #00ff00, #ffff00, #ff0000); width: ${fillWidth}px; height: 100%; transition: width 0.1s;"></div>
      </div>
      <div style="margin-top: 5px; font-size: 10px;">
        Level: ${(soundLevel * 100).toFixed(1)}% | 
        Sensitivity: ${showUI && soundSensitivitySlider ? soundSensitivitySlider.value().toFixed(1) : (storedSliderValues.soundSensitivity || 1.0).toFixed(1)}
      </div>
    `;
    
    soundLevelBar.html(barHTML);
  }
}

function storeSliderValues() {
  // Store current slider values before hiding UI
  storedSliderValues = {
    shift: shiftSlider ? shiftSlider.value() : 1.0,
    density: densitySlider ? densitySlider.value() : 3.8,
    channelNoiseSpeed: channelNoiseSpeed ? channelNoiseSpeed.value() : 0.2,
    ringShiftSpeed: ringShiftSpeedSlider ? ringShiftSpeedSlider.value() : 0.1,
    shiftAmount: shiftAmountSlider ? shiftAmountSlider.value() : 0.5,
    fadeStartInner: fadeStartInnerSlider ? fadeStartInnerSlider.value() : 0.0,
    fadeEndInner: fadeEndInnerSlider ? fadeEndInnerSlider.value() : 0.1,
    fadeStartOuter: fadeStartOuterSlider ? fadeStartOuterSlider.value() : 0.85,
    fadeEndOuter: fadeEndOuterSlider ? fadeEndOuterSlider.value() : 1.0,
    brushSize: brushSizeSlider ? brushSizeSlider.value() : 100,
    blurAmount: blurAmountSlider ? blurAmountSlider.value() : 30,
    metaballThreshold: metaballThresholdSlider ? metaballThresholdSlider.value() : 0.3,
    metaballSpeed: metaballSpeedSlider ? metaballSpeedSlider.value() : 0.1,
    metaballStroke: metaballStrokeSlider ? metaballStrokeSlider.value() : 0,
    soundSensitivity: soundSensitivitySlider ? soundSensitivitySlider.value() : 1.0
  };
  // Stored slider values
}

function restoreSliderValues() {
  // Restore slider values when showing UI
  if (storedSliderValues.shift && shiftSlider) shiftSlider.value(storedSliderValues.shift);
  if (storedSliderValues.density && densitySlider) densitySlider.value(storedSliderValues.density);
  if (storedSliderValues.channelNoiseSpeed && channelNoiseSpeed) channelNoiseSpeed.value(storedSliderValues.channelNoiseSpeed);
  if (storedSliderValues.ringShiftSpeed && ringShiftSpeedSlider) ringShiftSpeedSlider.value(storedSliderValues.ringShiftSpeed);
  if (storedSliderValues.shiftAmount && shiftAmountSlider) shiftAmountSlider.value(storedSliderValues.shiftAmount);
  if (storedSliderValues.fadeStartInner && fadeStartInnerSlider) fadeStartInnerSlider.value(storedSliderValues.fadeStartInner);
  if (storedSliderValues.fadeEndInner && fadeEndInnerSlider) fadeEndInnerSlider.value(storedSliderValues.fadeEndInner);
  if (storedSliderValues.fadeStartOuter && fadeStartOuterSlider) fadeStartOuterSlider.value(storedSliderValues.fadeStartOuter);
  if (storedSliderValues.fadeEndOuter && fadeEndOuterSlider) fadeEndOuterSlider.value(storedSliderValues.fadeEndOuter);
  if (storedSliderValues.brushSize && brushSizeSlider) brushSizeSlider.value(storedSliderValues.brushSize);
  if (storedSliderValues.blurAmount && blurAmountSlider) blurAmountSlider.value(storedSliderValues.blurAmount);
  if (storedSliderValues.metaballThreshold && metaballThresholdSlider) metaballThresholdSlider.value(storedSliderValues.metaballThreshold);
  if (storedSliderValues.metaballSpeed && metaballSpeedSlider) metaballSpeedSlider.value(storedSliderValues.metaballSpeed);
  if (storedSliderValues.metaballStroke && metaballStrokeSlider) metaballStrokeSlider.value(storedSliderValues.metaballStroke);
  if (storedSliderValues.soundSensitivity && soundSensitivitySlider) soundSensitivitySlider.value(storedSliderValues.soundSensitivity);
  // Restored slider values
}

function hideAllSliders() {
  // Hide all sliders using multiple methods
  const allSliders = [
    shiftSlider, densitySlider, channelNoiseSpeed, ringShiftSpeedSlider, shiftAmountSlider,
    fadeStartInnerSlider, fadeEndInnerSlider, fadeStartOuterSlider, fadeEndOuterSlider,
    brushSizeSlider, blurAmountSlider, metaballThresholdSlider, metaballSpeedSlider, metaballStrokeSlider,
    soundSensitivitySlider
  ];
  
  for (let slider of allSliders) {
    if (slider && slider.parent() && slider.parent().elt) {
      try {
        // Method 1: Set opacity to 0
        slider.parent().elt.style.opacity = '0';
        
        // Method 2: Set display to none
        slider.parent().elt.style.display = 'none';
        
        // Method 3: Set visibility to hidden
        slider.parent().elt.style.visibility = 'hidden';
        
        // Method 4: Set position to absolute and move off-screen
        slider.parent().elt.style.position = 'absolute';
        slider.parent().elt.style.left = '-9999px';
        slider.parent().elt.style.top = '-9999px';
        
        // Method 5: Set pointer-events to none
        slider.parent().elt.style.pointerEvents = 'none';
        
        // Method 6: Add CSS class
        slider.parent().elt.classList.add('slider-hidden');
        
        // Slider hidden
      } catch (e) {
        // Error hiding slider
      }
    }
  }
  
  // Also try to hide all divs that might be slider containers
  const allDivs = document.querySelectorAll('div');
  for (let div of allDivs) {
    if (div.style.position === 'relative' && div.style.width === '300px') {
      div.style.display = 'none';
      div.style.visibility = 'hidden';
      div.style.opacity = '0';
    }
  }
  
  // hideAllSliders function called
  
  // Additional aggressive hiding - hide all range inputs
  const allRangeInputs = document.querySelectorAll('input[type="range"]');
  for (let input of allRangeInputs) {
    input.style.display = 'none';
    input.style.visibility = 'hidden';
    input.style.opacity = '0';
  }
  
  // Hide all elements with slider-related classes
  const sliderElements = document.querySelectorAll('.slider, .p5-slider, [class*="slider"]');
  for (let element of sliderElements) {
    element.style.display = 'none';
    element.style.visibility = 'hidden';
    element.style.opacity = '0';
  }
}

function showAllSliders() {
  // Reset all slider visibility properties
  const allSliders = [
    shiftSlider, densitySlider, channelNoiseSpeed, ringShiftSpeedSlider, shiftAmountSlider,
    fadeStartInnerSlider, fadeEndInnerSlider, fadeStartOuterSlider, fadeEndOuterSlider,
    brushSizeSlider, blurAmountSlider, soundSensitivitySlider
  ];
  
  for (let slider of allSliders) {
    if (slider && slider.parent() && slider.parent().elt) {
      try {
        // Reset all hiding properties
        slider.parent().elt.style.opacity = '1';
        slider.parent().elt.style.display = 'block';
        slider.parent().elt.style.visibility = 'visible';
        slider.parent().elt.style.position = 'relative';
        slider.parent().elt.style.left = 'auto';
        slider.parent().elt.style.top = 'auto';
        slider.parent().elt.style.pointerEvents = 'auto';
        
        // Remove CSS class
        slider.parent().elt.classList.remove('slider-hidden');
        
        // Reset slider visibility properties
      } catch (e) {
        // Error showing slider
      }
    }
  }
  
  // Show all range inputs
  const allRangeInputs = document.querySelectorAll('input[type="range"]');
  for (let input of allRangeInputs) {
    input.style.display = 'block';
    input.style.visibility = 'visible';
    input.style.opacity = '1';
  }
  
  // Show all elements with slider-related classes
  const sliderElements = document.querySelectorAll('.slider, .p5-slider, [class*="slider"]');
  for (let element of sliderElements) {
    element.style.display = 'block';
    element.style.visibility = 'visible';
    element.style.opacity = '1';
  }
  
  // Show all divs that might be slider containers
  const allDivs = document.querySelectorAll('div');
  for (let div of allDivs) {
    if (div.style.position === 'relative' && div.style.width === '300px') {
      div.style.display = 'block';
      div.style.visibility = 'visible';
      div.style.opacity = '1';
    }
  }
  
  // All sliders should be visible now
}

function updateSliderVisibility() {
  // Show/hide lava sliders based on current mode and UI visibility
  let shouldShow = (distanceMode === 3) && showUI;
  
  const lavaSliders = [metaballThresholdSlider, metaballSpeedSlider, metaballStrokeSlider];
  
  for (let slider of lavaSliders) {
    if (slider && slider.parent() && slider.parent().elt) {
      try {
        if (shouldShow) {
          // Show lava sliders
          slider.parent().elt.style.opacity = '1';
          slider.parent().elt.style.display = 'block';
          slider.parent().elt.style.visibility = 'visible';
          slider.parent().elt.style.position = 'relative';
          slider.parent().elt.style.left = 'auto';
          slider.parent().elt.style.top = 'auto';
          slider.parent().elt.style.pointerEvents = 'auto';
        } else {
          // Hide lava sliders
          slider.parent().elt.style.opacity = '0';
          slider.parent().elt.style.display = 'none';
          slider.parent().elt.style.visibility = 'hidden';
          slider.parent().elt.style.position = 'absolute';
          slider.parent().elt.style.left = '-9999px';
          slider.parent().elt.style.top = '-9999px';
          slider.parent().elt.style.pointerEvents = 'none';
        }
      } catch (e) {
        // Error updating lava slider visibility
      }
    }
  }
}

function drawMetaballPreview() {
  // Switch to 2D mode for UI drawing
  resetShader();
  camera();
  
  // Convert WEBGL coordinates to screen coordinates
  let screenX = mouseX - width/2;
  let screenY = mouseY - height/2;
  
  // Full screen metaball area
  let metaballAreaX = -(width/2);
  let metaballAreaY = -(height/2);
  let metaballAreaSize = width;
  
  if (screenX >= metaballAreaX && screenX <= metaballAreaX + metaballAreaSize &&
      screenY >= metaballAreaY && screenY <= metaballAreaY + metaballAreaSize) {
    
    // Use brush size for metaball preview
    let previewSize = brushSizeSlider.value();
    
    // Draw metaball preview circle
    noFill();
    stroke(255, 0, 255, 150); // Semi-transparent magenta for metaball preview
    strokeWeight(2);
    circle(screenX, screenY, previewSize);
    
    // Draw center dot
    fill(255, 0, 255, 200); // Magenta for metaball preview
    noStroke();
    circle(screenX, screenY, 3);
  }
}



function updateMetaballInfo() {
  paintInfoDiv.show();
  let viewMode = showRawCanvas ? "RAW" : "CLUE";
  let infoText = `
    <strong>METABALL MODE:</strong><br>
    Lava Lamp Effect<br>
    ${metaballs.length} Metaballs<br>
    Size: ${metaballSize}<br>
    View: ${viewMode}<br>
    Press C to toggle view<br><br>
    <strong>CONTROLS:</strong><br>
    Click to add metaball<br>
    Right-click to remove<br>
    Mouse Wheel - Change size<br>
    4 - Return to this mode
  `;
  paintInfoDiv.html(infoText);
}

function drawBrushPreview() {
  // Switch to 2D mode for UI drawing
  resetShader();
  camera();
  
  // Convert WEBGL coordinates to screen coordinates
  let screenX = mouseX - width/2;
  let screenY = mouseY - height/2;
  
  // Draw brush preview circle
  noFill();
  if (isNegativeMode) {
    stroke(255, 0, 0, 150); // Semi-transparent red for negative mode
  } else {
    stroke(255, 150); // Semi-transparent white for positive mode
  }
  strokeWeight(2);
  circle(screenX, screenY, brushSizeSlider.value());
  
  // Draw center dot
  if (isNegativeMode) {
    fill(255, 0, 0, 200); // Red for negative mode
  } else {
    fill(255, 200); // White for positive mode
  }
  noStroke();
  circle(screenX, screenY, 3);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  pathCanvas = createGraphics(width, height);
  pathCanvas.pixelDensity(1);
  pathCanvas.clear();
  pathGraphics = createGraphics(width, height);
  pathGraphics.pixelDensity(1);
  pathGraphics.clear();
  
  // Recreate metaball canvas with new dimensions
  metaballCanvas = createGraphics(width, height);
  metaballCanvas.pixelDensity(1);
  
  // Update UI element positions
  if (fpsDiv) fpsDiv.position(width - 80, height - 30);
  if (modeSelectorDiv) modeSelectorDiv.position(10, height - 30);
  if (soundLevelBar) soundLevelBar.position(width - 200, height - 80);
}

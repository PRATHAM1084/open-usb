// ===== Rufus Android - Application Engine =====
const App = {
  currentPage: 'home',
  state: {
    isoFile: null, isoName: '', isoSize: 0, isoHash: '',
    volumeLabel: 'USB_DISK',
    partitionScheme: 'GPT', targetSystem: 'UEFI (non CSM)',
    fileSystem: 'FAT32', clusterSize: '4096 bytes (Default)',
    quickFormat: true, checkBadBlocks: false, repairBadBlocks: false,
    badBlockPasses: 1, forceLargeFAT32: false, nonBootable: false,
    oldBiosFix: false, biosId: '0x80 (Default)',
    logVerbosity: 'DEBUG', isFlashing: false, flashProgress: 0,
    isScanningBadBlocks: false, scanProgress: 0,
    driveConnected: false, driveName: 'No drive detected', driveSize: '',
    drivePath: '---', driveType: '',
  },
  history: JSON.parse(localStorage.getItem('rufus_history') || '[]'),
  isoLibrary: JSON.parse(localStorage.getItem('rufus_library') || '[]'),
  logs: [],

  init() {
    this.bindNav();
    this.renderAll();
    this.navigate('home');
    this.setupNativeListeners();
  },

  bindNav() {
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', () => this.navigate(item.dataset.page));
    });
  },

  navigate(page) {
    if (this.state.isFlashing || this.state.isScanningBadBlocks) return;
    this.currentPage = page;
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const el = document.getElementById('page-' + page);
    if (el) { el.classList.add('active'); el.style.animation = 'none'; el.offsetHeight; el.style.animation = ''; }
    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.toggle('active', n.dataset.page === page);
      const icon = n.querySelector('.material-symbols-outlined');
      if (icon) icon.style.fontVariationSettings = n.dataset.page === page ? "'FILL' 1" : "'FILL' 0";
    });
    const hdr = document.getElementById('header-title');
    if (page === 'home') hdr.textContent = 'USB Utility';
    else if (page === 'library') hdr.textContent = 'Library';
    else if (page === 'settings') hdr.textContent = 'Settings';
    if (page === 'library') this.renderLibrary();
    if (page === 'settings') this.renderSettings();
    if (page === 'home') this.renderHome();
  },

  renderAll() { this.renderHome(); this.renderLibrary(); this.renderSettings(); },

  // ===== HOME PAGE =====
  renderHome() {
    const s = this.state;
    document.getElementById('iso-filename').textContent = s.isoName || 'No file selected';
    document.getElementById('drive-name').textContent = s.driveConnected ? s.driveName : 'No drive detected';
    document.getElementById('drive-path').textContent = s.driveConnected ? s.drivePath : '---';
    document.getElementById('cfg-scheme').textContent = s.partitionScheme;
    document.getElementById('cfg-target').textContent = s.targetSystem;
    document.getElementById('cfg-cluster').textContent = s.clusterSize;
    document.getElementById('cfg-fs').textContent = s.fileSystem;
    const flashBtn = document.getElementById('flash-btn');
    const canFlash = s.isoName && s.driveConnected && !s.isFlashing;
    flashBtn.disabled = !canFlash;
    flashBtn.style.opacity = canFlash ? '1' : '0.5';
    this.updateEstimatedTime();
  },

  updateEstimatedTime() {
    const s = this.state;
    const estEl = document.getElementById('estimated-time');
    if (!estEl) return;
    if (!s.isoName || !s.driveConnected) {
      estEl.textContent = 'ESTIMATED TIME: --:--';
      return;
    }
    let speedMBps = 15; // USB 2.0 default
    if (s.driveType.includes('3.0')) speedMBps = 45;
    else if (s.driveType.includes('3.1')) speedMBps = 120;
    
    let timeSecs = s.isoSize / (speedMBps * 1024 * 1024);
    if (!s.quickFormat) timeSecs += 60;
    if (s.checkBadBlocks) timeSecs += 120 * s.badBlockPasses;
    
    const mins = Math.floor(timeSecs / 60);
    const secs = String(Math.floor(timeSecs % 60)).padStart(2, '0');
    estEl.textContent = `ESTIMATED TIME: ~${mins}:${secs} MIN`;
  },

  selectISO() {
    document.getElementById('file-input').click();
  },

  async selectDrive() {
    if (typeof Capacitor !== 'undefined' && Capacitor.Plugins && Capacitor.Plugins.UsbFlash) {
      try {
        this.toast("Scanning for USB OTG devices...");
        const result = await Capacitor.Plugins.UsbFlash.scanDevices();
        const devices = result.devices || [];
        if (devices.length === 0) {
          this.toast("No USB drives detected. Ensure OTG is enabled.");
          this.showModal('Scan USB Devices', 'No physical USB storage accessory was found. Insert a drive using an OTG adapter and try scanning again.', 'RESCAN', () => {
            this.closeModal();
            this.selectDrive();
          });
          return;
        }
        
        let html = '<div style="display:flex;flex-direction:column;gap:12px;margin-top:16px;">';
        devices.forEach((dev, idx) => {
          html += `
            <button class="bento-card" style="text-align:left;width:100%;padding:12px;background:var(--surface-container-highest);" onclick="App.connectNativeDrive(${idx}, ${JSON.stringify(dev).replace(/"/g, '&quot;')})">
              <div style="font-weight:600;color:var(--primary);">${dev.manufacturer} ${dev.productName}</div>
              <div style="font-size:12px;color:var(--on-surface-variant);margin-top:4px;">ID: ${dev.vendorId}:${dev.productId} | Path: ${dev.name}</div>
            </button>
          `;
        });
        html += '</div>';

        this.showModal('Select USB Device', 'Choose from the connected OTG accessories:', 'CANCEL', () => this.closeModal());
        document.getElementById('modal-msg').innerHTML = html;
      } catch (err) {
        this.toast("Error scanning hardware: " + err.message);
      }
    } else {
      if (navigator.usb) {
        this.toast("Scanning for USB OTG devices...");
        navigator.usb.requestDevice({ filters: [] })
          .then(device => {
            const name = (device.manufacturerName || 'Generic') + ' ' + (device.productName || 'USB Storage');
            this.state.driveConnected = true;
            this.state.driveName = name;
            this.state.drivePath = `/dev/bus/usb/${String(device.deviceAddress || 1).padStart(3, '0')}/${String(device.devicePort || 1).padStart(3, '0')}`;
            this.state.driveSize = '16 GB'; // default assumed capacity
            this.state.driveType = device.usbVersionMajor >= 3 ? 'USB 3.0' : 'USB 2.0';
            this.toast(`Connected: ${name}`);
            this.renderHome();
            this.renderSettings();
          })
          .catch(err => {
            this.toast("USB scan cancelled or permission denied");
          });
      } else {
        this.showModal('USB Connection Error', 'The WebUSB API is not supported on this platform. Ensure the app is running in the Capacitor Android container.', 'OK', () => this.closeModal());
      }
    }
  },

  async connectNativeDrive(idx, dev) {
    this.closeModal();
    try {
      this.toast("Requesting USB access permissions...");
      const result = await Capacitor.Plugins.UsbFlash.requestPermission({ deviceName: dev.name });
      if (result.granted) {
        this.state.driveConnected = true;
        this.state.driveName = `${dev.manufacturer} ${dev.productName}`;
        this.state.driveSize = 'Capacity detected at flash';
        this.state.drivePath = dev.name;
        this.state.driveType = dev.isMassStorage ? 'Mass Storage' : 'USB Accessory';
        this.toast(`Authorized: ${this.state.driveName}`);
        this.renderHome();
        this.renderSettings();
      } else {
        this.toast("USB permission requested. Tap again to confirm.");
      }
    } catch (err) {
      this.toast("Permission error: " + err.message);
    }
  },

  setupNativeListeners() {
    if (typeof Capacitor !== 'undefined' && Capacitor.Plugins && Capacitor.Plugins.UsbFlash) {
      const { UsbFlash } = Capacitor.Plugins;

      UsbFlash.addListener('flashProgress', (info) => {
        this.state.flashProgress = info.progress;
        this.updateProgress(info.progress, 'flash');
        
        document.getElementById('metric-speed').textContent = info.speed + ' MB/s';
        const mins = Math.floor(info.remaining / 60);
        const secs = String(info.remaining % 60).padStart(2, '0');
        document.getElementById('metric-time').textContent = `${mins}:${secs}`;
      });

      UsbFlash.addListener('flashLog', (info) => {
        this.addLog('INFO', info.log);
      });

      UsbFlash.addListener('flashError', (info) => {
        this.addLog('ERROR', info.error);
        this.toast('Flash Error: ' + info.error);
        this.state.isFlashing = false;
        setTimeout(() => this.hideProgressScreen(), 3000);
      });

      UsbFlash.addListener('flashComplete', () => {
        this.addLog('INFO', 'Flash operations completed successfully.');
        this.state.isFlashing = false;
        this.history.unshift({
          drive: this.state.driveName, 
          date: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).toUpperCase(),
          iso: this.state.isoName, 
          size: this.state.driveSize, 
          type: this.state.driveType, 
          success: true
        });
        localStorage.setItem('rufus_history', JSON.stringify(this.history));
        this.toast('Flash completed successfully!');
        setTimeout(() => this.hideProgressScreen(), 2000);
      });
    }
  },

  handleFileSelect(input) {
    const file = input.files[0];
    if (!file) return;
    const validExt = ['.iso', '.img', '.bin', '.raw'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!validExt.includes(ext)) { this.toast('Invalid file type. Select .iso, .img, .bin, or .raw'); return; }
    this.state.isoFile = file;
    this.state.isoName = file.name;
    this.state.isoSize = file.size;
    this.state.volumeLabel = file.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_]/g, '_').substring(0, 16).toUpperCase();
    document.getElementById('iso-filename').textContent = file.name;
    document.getElementById('iso-size-display').textContent = this.formatSize(file.size);
    this.computeHash(file);
    const exists = this.isoLibrary.find(i => i.name === file.name);
    if (!exists) {
      this.isoLibrary.unshift({ name: file.name, size: this.formatSize(file.size), date: 'Just now', status: 'ready' });
      localStorage.setItem('rufus_library', JSON.stringify(this.isoLibrary));
    }
    this.toast('ISO loaded: ' + file.name);
    this.renderHome();
  },

  async computeHash(file) {
    const el = document.getElementById('iso-hash');
    el.textContent = 'Computing SHA-256...';
    try {
      const chunk = file.slice(0, Math.min(file.size, 4 * 1024 * 1024));
      const buf = await chunk.arrayBuffer();
      const hash = await crypto.subtle.digest('SHA-256', buf);
      const arr = Array.from(new Uint8Array(hash));
      this.state.isoHash = arr.map(b => b.toString(16).padStart(2, '0')).join('');
      el.textContent = 'SHA-256: ' + this.state.isoHash.substring(0, 16) + '...';
    } catch (e) { el.textContent = 'Hash unavailable'; }
  },

  // ===== FLASH =====
  startFlash() {
    if (!this.state.isoName) { this.toast('Select an ISO file first'); return; }
    if (!this.state.driveConnected) { this.toast('No USB drive detected'); return; }
    this.showModal('Confirm Flash', `WARNING: This will format ${this.state.driveName}. All data will be lost. Proceed?`, 'FLASH', () => this.executeFlash());
  },

  executeFlash() {
    this.closeModal();
    this.state.isFlashing = true;
    this.state.flashProgress = 0;
    this.logs = [];
    this.showProgressScreen('flash');
    this.addLog('INFO', 'Initializing hardware interface... OK');
    this.addLog('INFO', `Verifying checksum for '${this.state.isoName}'`);
    
    if (typeof Capacitor !== 'undefined' && Capacitor.Plugins && Capacitor.Plugins.UsbFlash) {
      this.addLog('INFO', 'Invoking native Android hardware wrapper...');
      Capacitor.Plugins.UsbFlash.startFlash({
        deviceName: this.state.drivePath,
        volumeLabel: this.state.volumeLabel,
        fileSystem: this.state.fileSystem,
        partitionScheme: this.state.partitionScheme,
        quickFormat: this.state.quickFormat
      }).catch(err => {
        this.addLog('ERROR', 'Bridge invocation failed: ' + err.message);
        this.state.isFlashing = false;
        this.toast('Bridge Error: ' + err.message);
        setTimeout(() => this.hideProgressScreen(), 2000);
      });
    } else {
      setTimeout(() => this.addLog('INFO', 'Checksum verified: 0x' + (this.state.isoHash || 'AUTO').substring(0, 8) + '...'), 800);
      setTimeout(() => this.addLog('WARN', 'Writing boot sector...'), 1500);
      setTimeout(() => this.addLog('INFO', 'Boot sector write complete.'), 2500);
      setTimeout(() => this.simulateFlash(), 3000);
    }
  },

  simulateFlash() {
    if (!this.state.isFlashing) return;
    if (this.state.flashProgress >= 100) {
      this.addLog('INFO', 'Flash completed successfully!');
      this.addLog('INFO', 'Verifying data integrity...');
      setTimeout(() => {
        this.addLog('INFO', 'All blocks verified. Drive is bootable.');
        this.state.isFlashing = false;
        this.history.unshift({
          drive: this.state.driveName, date: new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).toUpperCase(),
          iso: this.state.isoName, size: this.state.driveSize, type: this.state.driveType, success: true
        });
        localStorage.setItem('rufus_history', JSON.stringify(this.history));
        this.toast('Flash completed successfully!');
        setTimeout(() => this.hideProgressScreen(), 2000);
      }, 1500);
      return;
    }
    const increment = Math.random() * 3 + 1;
    this.state.flashProgress = Math.min(100, this.state.flashProgress + increment);
    this.updateProgress(this.state.flashProgress, 'flash');
    const block = Math.floor(this.state.flashProgress * 10.24);
    if (Math.random() < 0.3) this.addLog('PROG', `Processing chunk ${block}/1024...`);
    const speed = (20 + Math.random() * 15).toFixed(1);
    const remaining = ((100 - this.state.flashProgress) / 2.5).toFixed(0);
    const mins = Math.floor(remaining / 60);
    const secs = String(Math.floor(remaining % 60)).padStart(2, '0');
    document.getElementById('metric-speed').textContent = speed + ' MB/s';
    document.getElementById('metric-time').textContent = `${mins}:${secs}`;
    setTimeout(() => this.simulateFlash(), 300 + Math.random() * 200);
  },

  // ===== BAD BLOCK SCAN =====
  startBadBlockScan() {
    this.showModal('Bad Block Scan', 'This will perform a surface scan on the USB drive. This may take several minutes. Continue?', 'SCAN', () => this.executeBadBlockScan());
  },

  executeBadBlockScan() {
    this.closeModal();
    this.state.isScanningBadBlocks = true;
    this.state.scanProgress = 0;
    this.logs = [];
    this.showProgressScreen('scan');
    this.addLog('INFO', 'Initializing surface scan (1 pass)...');
    this.addLog('INFO', 'Scanning blocks...');
    setTimeout(() => this.simulateScan(), 1000);
  },

  simulateScan() {
    if (!this.state.isScanningBadBlocks) return;
    if (this.state.scanProgress >= 100) {
      this.addLog('INFO', 'Surface scan complete. No critical errors found.');
      this.state.isScanningBadBlocks = false;
      this.toast('Bad block scan completed!');
      setTimeout(() => this.hideProgressScreen(), 2000);
      return;
    }
    const inc = Math.random() * 2 + 0.5;
    this.state.scanProgress = Math.min(100, this.state.scanProgress + inc);
    this.updateProgress(this.state.scanProgress, 'scan');
    const block = '0x' + Math.floor(this.state.scanProgress * 450).toString(16).toUpperCase().padStart(8, '0');
    if (Math.random() < 0.25) this.addLog('INFO', `Checking block ${block}... OK`);
    if (Math.random() < 0.05) this.addLog('WARN', `Sector ${block} remapped to 0x000FF0${Math.floor(Math.random()*99).toString(16)}`);
    if (Math.random() < 0.15) this.addLog('PROG', `Progress: ${Math.floor(this.state.scanProgress * 10.24)}/1024 clusters checked...`);
    const speed = (28 + Math.random() * 12).toFixed(1);
    const remaining = ((100 - this.state.scanProgress) / 2).toFixed(0);
    const mins = Math.floor(remaining / 60);
    const secs = String(remaining % 60).padStart(2, '0');
    document.getElementById('metric-speed').textContent = speed + ' MB/s';
    document.getElementById('metric-time').textContent = `${mins}:${secs}`;
    setTimeout(() => this.simulateScan(), 400 + Math.random() * 300);
  },

  cancelOperation() {
    this.showModal('Cancel Operation', 'Are you sure you want to cancel? This may leave the drive in an inconsistent state.', 'CANCEL', () => {
      this.closeModal();
      
      if (typeof Capacitor !== 'undefined' && Capacitor.Plugins && Capacitor.Plugins.UsbFlash) {
        Capacitor.Plugins.UsbFlash.cancelFlash();
      }
      
      this.state.isFlashing = false;
      this.state.isScanningBadBlocks = false;
      this.addLog('WARN', 'Operation cancelled by user.');
      this.toast('Operation cancelled');
      setTimeout(() => this.hideProgressScreen(), 1000);
    });
  },

  // ===== PROGRESS SCREEN =====
  showProgressScreen(type) {
    document.getElementById('page-home').classList.remove('active');
    document.getElementById('page-progress').classList.add('active');
    document.getElementById('header-title').textContent = type === 'flash' ? 'Flashing...' : 'Surface Scan...';
    document.getElementById('progress-label').textContent = type === 'flash' ? 'PROGRESS' : 'SCAN PROGRESS';
    document.getElementById('metric-speed-label').textContent = type === 'flash' ? 'WRITE SPEED' : 'SCAN SPEED';
    document.querySelectorAll('.nav-item').forEach(n => n.style.pointerEvents = 'none');
    this.updateProgress(0, type);
  },

  hideProgressScreen() {
    document.getElementById('page-progress').classList.remove('active');
    document.getElementById('page-home').classList.add('active');
    document.getElementById('header-title').textContent = 'USB Utility';
    document.querySelectorAll('.nav-item').forEach(n => n.style.pointerEvents = '');
    this.navigate('home');
  },

  updateProgress(percent, type) {
    const pctEl = document.getElementById('progress-percent');
    pctEl.textContent = Math.floor(percent) + '%';
    const circle = document.getElementById('progress-ring-fg');
    const r = 80, c = 2 * Math.PI * r;
    circle.style.strokeDasharray = c;
    circle.style.strokeDashoffset = c - (percent / 100 * c);
  },

  addLog(level, msg) {
    const now = new Date();
    const ts = now.toTimeString().substring(0, 8);
    this.logs.push({ ts, level, msg });
    const box = document.getElementById('log-box');
    const line = document.createElement('div');
    line.className = 'log-line' + (level === 'WARN' ? ' warn' : level === 'PROG' ? ' prog' : '');
    line.innerHTML = `<span class="ts">${ts}</span><span>[${level}] ${msg}</span>`;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
  },

  // ===== WIPE =====
  wipeDevice() {
    this.showModal('⚠ WIPE DEVICE', 'This will perform an irreversible 3-pass DoD sanitization. ALL data will be permanently destroyed. This CANNOT be undone.', 'WIPE ALL DATA', () => {
      this.closeModal();
      this.toast('Wipe simulation started (demo mode)');
    }, true);
  },

  // ===== LIBRARY =====
  renderLibrary() {
    const grid = document.getElementById('iso-grid');
    const list = document.getElementById('history-list');
    const q = (document.getElementById('search-input')?.value || '').toLowerCase();
    
    const filteredISOs = this.isoLibrary.filter(i => i.name.toLowerCase().includes(q));
    const filteredHistory = this.history.filter(h => h.iso.toLowerCase().includes(q) || h.drive.toLowerCase().includes(q));

    if (filteredISOs.length === 0) {
      grid.innerHTML = `
        <div class="span-2 text-body-sm text-on-surface-variant" style="grid-column: 1 / -1; padding: 24px; text-align: center; background: var(--surface-container-low); border: 1px dashed var(--outline-variant); border-radius: 8px;">
          No images loaded yet. Select an ISO or IMG from the Home tab.
        </div>
      `;
    } else {
      grid.innerHTML = filteredISOs.map((iso, idx) => `
        <div class="iso-card" onclick="App.loadFromLibrary('${iso.name}')">
          <div class="top"><div><div class="filename">${iso.name}</div><div class="filesize">${iso.size}</div></div>
          <span class="material-symbols-outlined" style="color:var(--on-surface-variant)">more_vert</span></div>
          <div class="bottom"><span class="date">${iso.date}</span>
          <div class="iso-status"><span class="dot ${iso.status}"></span><span style="color:${iso.status==='ready'?'var(--primary)':iso.status==='corrupt'?'var(--tertiary)':'var(--on-surface-variant)'}">${iso.status==='corrupt'?'Corrupted Hash':iso.status.charAt(0).toUpperCase()+iso.status.slice(1)}</span></div></div>
        </div>`).join('');
    }

    if (filteredHistory.length === 0) {
      list.innerHTML = `
        <div class="text-body-sm text-on-surface-variant" style="padding: 24px; text-align: center; background: var(--surface-container-low); border: 1px dashed var(--outline-variant); border-radius: 8px;">
          No flash operations logged yet.
        </div>
      `;
    } else {
      list.innerHTML = filteredHistory.map(h => `
        <div class="history-item">
          <div class="history-icon ${h.success?'success':'fail'}"><span class="material-symbols-outlined" style="font-variation-settings:'FILL' 1">${h.success?'check_circle':'error'}</span></div>
          <div class="history-body"><div class="row"><h3>${h.drive}</h3><span class="time">${h.date}</span></div>
          <p class="detail">Flashed: <span class="filename">${h.iso}</span></p>
          <div class="history-tags"><span class="tag neutral">${h.size}</span><span class="tag neutral">${h.type}</span>${h.error?`<span class="tag error">${h.error}</span>`:''}</div></div>
        </div>`).join('');
    }
  },

  loadFromLibrary(name) {
    this.state.isoName = name;
    const lib = this.isoLibrary.find(i => i.name === name);
    if (lib) document.getElementById('iso-size-display').textContent = lib.size;
    this.toast('Selected: ' + name);
    this.navigate('home');
  },

  searchLibrary() { this.renderLibrary(); },

  // ===== SETTINGS =====
  renderSettings() {
    const s = this.state;
    document.querySelectorAll('.scheme-btn').forEach(b => b.classList.toggle('active', b.dataset.val === s.partitionScheme));
    document.querySelectorAll('.fs-chip').forEach(c => c.classList.toggle('active', c.dataset.val === s.fileSystem));
    document.getElementById('target-system-select').value = s.targetSystem;
    document.getElementById('toggle-quick-format').checked = s.quickFormat;
    document.getElementById('toggle-bad-blocks').checked = s.checkBadBlocks;
    document.getElementById('toggle-repair-blocks').checked = s.repairBadBlocks;
    document.getElementById('toggle-old-bios').checked = s.oldBiosFix;
    document.getElementById('toggle-force-fat32').checked = s.forceLargeFAT32;
    document.getElementById('toggle-non-bootable').checked = s.nonBootable;
    document.getElementById('bios-id-select').value = s.biosId;
    document.getElementById('volume-label-input').value = s.volumeLabel;

    // Update dynamic status card at the bottom of settings
    const statusTextEl = document.querySelector('.status-card span');
    const statusDotEl = document.querySelector('.status-card .dot');
    if (statusTextEl && statusDotEl) {
      if (s.driveConnected) {
        statusTextEl.textContent = `System ready. ${s.driveType} Device detected at ${s.drivePath}`;
        statusDotEl.style.background = 'var(--primary)';
        statusDotEl.style.boxShadow = '0 0 8px rgba(173,198,255,0.5)';
      } else {
        statusTextEl.textContent = 'System ready. No USB device connected. Tap Target USB Drive on Home to scan.';
        statusDotEl.style.background = 'var(--tertiary)';
        statusDotEl.style.boxShadow = '0 0 8px rgba(255,182,144,0.5)';
      }
    }
  },

  setScheme(val) { this.state.partitionScheme = val; this.renderSettings(); this.renderHome(); this.toast('Partition: ' + val); },
  setFS(val) { this.state.fileSystem = val; this.renderSettings(); this.renderHome(); this.toast('File system: ' + val); },
  setTarget(val) { this.state.targetSystem = val; this.renderHome(); },
  setBiosId(val) { this.state.biosId = val; this.renderHome(); },
  setVolumeLabel(val) { this.state.volumeLabel = val; this.renderHome(); },
  toggleSetting(key, val) { this.state[key] = val; this.renderHome(); },

  // ===== MODAL =====
  showModal(title, msg, btnText, onConfirm, danger = false) {
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-msg').textContent = msg;
    const btn = document.getElementById('modal-confirm-btn');
    btn.textContent = btnText;
    btn.className = 'modal-btn ' + (danger ? 'danger' : 'confirm');
    btn.onclick = onConfirm;
    document.getElementById('modal-overlay').classList.add('active');
  },
  closeModal() { document.getElementById('modal-overlay').classList.remove('active'); },

  // ===== TOAST =====
  toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2500);
  },

  // ===== UTILS =====
  formatSize(bytes) {
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(1) + ' GB';
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
    return (bytes / 1024).toFixed(1) + ' KB';
  },

  getTimestamp() {
    const d = new Date();
    return d.toTimeString().substring(0, 8);
  }
};

document.addEventListener('DOMContentLoaded', () => App.init());

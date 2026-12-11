/**
 * CineCode Studio — Multi-Project Task Queue Manager (Mendukung >10 Proyek Sekaligus!)
 * Memungkinkan pengguna menambahkan 10, 15, 20+ proyek ke antrean Task Mode,
 * menjalankan semuanya satu per satu secara otomatis, dan memantau log detail "sedang ngapain aja"
 * pada setiap proyek secara live.
 */
window.CineCodeTaskQueue = (() => {
  const queue = [];
  let isRunning = false;
  let listeners = [];

  function subscribe(fn) {
    listeners.push(fn);
  }

  function notify() {
    const snapshot = queue.map((item) => ({ ...item, tasks: (item.tasks || []).map((t) => ({ ...t })) }));
    listeners.forEach((fn) => fn(snapshot, isRunning));
  }

  function addTask(payload) {
    const job = {
      jobId: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: payload.title,
      theme: payload.theme,
      stylePrompt: payload.stylePrompt,
      ratio: payload.ratio,
      durationSec: payload.durationSec,
      status: 'queued', // queued | running | done | error
      pct: 0,
      currentAction: 'Menunggu giliran di antrean Gemini Task...',
      tasks: [],
      error: '',
      resultProject: null,
      createdAt: new Date().toISOString()
    };
    queue.push(job);
    notify();
    return job;
  }

  function removeTask(jobId) {
    const idx = queue.findIndex((j) => j.jobId === jobId);
    if (idx >= 0 && queue[idx].status !== 'running') {
      queue.splice(idx, 1);
      notify();
    }
  }

  function clearCompleted() {
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i].status === 'done' || queue[i].status === 'error') {
        queue.splice(i, 1);
      }
    }
    notify();
  }

  function getJob(jobId) {
    return queue.find((j) => j.jobId === jobId) || null;
  }

  async function runAll(onJobComplete = () => {}) {
    if (isRunning) return;
    isRunning = true;
    notify();

    try {
      while (true) {
        const nextJob = queue.find((j) => j.status === 'queued');
        if (!nextJob) break;

        nextJob.status = 'running';
        nextJob.pct = 5;
        nextJob.currentAction = 'Memulai Gemini Task Agent...';
        notify();

        try {
          const project = await window.CineCodeAPI.generateProject(
            {
              title: nextJob.title,
              theme: nextJob.theme,
              stylePrompt: nextJob.stylePrompt,
              ratio: nextJob.ratio,
              durationSec: nextJob.durationSec
            },
            (update) => {
              nextJob.pct = update.pct || nextJob.pct;
              nextJob.currentAction = update.heading || nextJob.currentAction;
              nextJob.tasks = update.tasks || nextJob.tasks;
              notify();
            }
          );
          nextJob.status = 'done';
          nextJob.pct = 100;
          nextJob.currentAction = 'Selesai! Siap preview, revisi, & download.';
          nextJob.resultProject = project;
          notify();
          onJobComplete(nextJob, project);
        } catch (err) {
          nextJob.status = 'error';
          nextJob.error = err.message || 'Gagal menjalankan task';
          nextJob.currentAction = `Gagal: ${nextJob.error}`;
          notify();
        }
      }
    } finally {
      isRunning = false;
      notify();
    }
  }

  return { subscribe, addTask, removeTask, clearCompleted, getJob, runAll, getAll: () => queue };
})();

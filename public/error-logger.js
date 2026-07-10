window.addEventListener('error', function(e) {
  fetch('http://localhost:5173/__log_error', { method: 'POST', body: e.message });
});

// Browser adapter for the E-REKON Supabase Edge API.
// Public project URL is configuration, not a secret. Never place service-role keys here.
(function () {
  'use strict';
  var config = window.EREKON_SUPABASE_CONFIG || {};
  function endpoint() {
    var base = String(config.url || '').replace(/\/$/, '');
    if (!base || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)) {
      throw new Error('Alamat proyek Supabase belum dikonfigurasi.');
    }
    return base + '/functions/v1/erekon-api';
  }
  var mappings = {
    apiLogin: function (a) { return { action: 'login', username: a[0], password: a[1] }; },
    apiKeepAlive: function (a) { return { action: 'keepAlive', token: a[0] }; },
    apiLogout: function (a) { return { action: 'logout', token: a[0] }; },
    apiChangeOwnPassword: function (a) { return { action: 'changeOwnPassword', token: a[0], oldPassword: a[1], newPassword: a[2] }; },
    apiLoadApplicationData: function (a) { return { action: 'loadApplicationData', token: a[0] }; },
    apiSaveApplicationData: function (a) { return { action: 'saveApplicationData', token: a[0], data: a[1], expectedRevision: a[2] }; },
    apiInitializeApplicationData: function (a) { return { action: 'initializeApplicationData', token: a[0], data: a[1] }; },
    apiOperatorRegister: function (a) { return { action: 'operatorRegister', displayName: a[0], username: a[1], password: a[2] }; },
    apiGetMySkpdResponsibility: function (a) { return { action: 'getMySkpdResponsibility', token: a[0] }; },
    apiAdminListSkpdResponsibilities: function (a) { return { action: 'adminListSkpdResponsibilities', token: a[0] }; },
    apiAdminSetSkpdResponsibility: function (a) { return { action: 'adminSetSkpdResponsibility', token: a[0], skpdId: a[1], eligibleOperatorNameId: a[2] }; },
    apiAdminClearSkpdResponsibility: function (a) { return { action: 'adminClearSkpdResponsibility', token: a[0], skpdId: a[1] }; },
    apiAdminListEligibleOperatorNames: function (a) { return { action: 'adminListEligibleOperatorNames', token: a[0] }; },
    apiAdminAddEligibleOperatorName: function (a) { return { action: 'adminAddEligibleOperatorName', token: a[0], fullName: a[1] }; },
    apiAdminBulkAddEligibleOperatorNames: function (a) { return { action: 'adminBulkAddEligibleOperatorNames', token: a[0], names: a[1] }; },
    apiAdminSetEligibleOperatorNameActive: function (a) { return { action: 'adminSetEligibleOperatorNameActive', token: a[0], id: a[1], active: a[2] }; },
    apiAdminDeleteEligibleOperatorName: function (a) { return { action: 'adminDeleteEligibleOperatorName', token: a[0], id: a[1] }; },
    apiAdminListOperatorRegistrationRequests: function (a) { return { action: 'adminListOperatorRegistrationRequests', token: a[0], status: a[1] || 'pending' }; },
    apiAdminReviewOperatorRegistration: function (a) { return { action: 'adminReviewOperatorRegistration', token: a[0], requestId: a[1], decision: a[2], reason: a[3] || '' }; },
    apiAdminListUsers: function (a) { return { action: 'adminListUsers', token: a[0] }; },
    apiAdminCreateOperator: function (a) { return { action: 'adminCreateOperator', token: a[0], displayName: a[1], username: a[2], temporaryPassword: a[3] }; },
    apiAdminResetOperatorPassword: function (a) { return { action: 'adminResetOperatorPassword', token: a[0], userId: a[1], temporaryPassword: a[2] }; },
    apiAdminSetOperatorActive: function (a) { return { action: 'adminSetOperatorActive', token: a[0], userId: a[1], active: a[2] }; },
    apiAdminDeleteOperator: function (a) { return { action: 'adminDeleteOperator', token: a[0], userId: a[1] }; },
    apiAdminClearSimda: function (a) { return { action: 'adminClearSimda', token: a[0], expectedRevision: a[1] }; },
    apiGetAuditLog: function (a) { return { action: 'adminGetAuditLog', token: a[0], limit: a[1] }; },
    apiAdminGetReconciliationNotifications: function (a) { return { action: 'adminGetReconciliationNotifications', token: a[0], limit: a[1] }; },
    apiMarkNotificationsRead: function (a) { return { action: 'markNotificationsRead', token: a[0], ids: a[1] }; },
    apiSubmitReconciliation: function (a) { return { action: 'operatorSubmitReconciliation', token: a[0], skpdId: a[1], period: a[2] }; },
    apiOperatorGetMyGroupReconciliationStatuses: function (a) { return { action: 'operatorGetMyGroupReconciliationStatuses', token: a[0], period: a[1] }; },
    apiOperatorSubmitGroupReconciliation: function (a) { return { action: 'operatorSubmitGroupReconciliation', token: a[0], groupId: a[1], period: a[2] }; },
    apiAdminGetGroupReconciliationStatuses: function (a) { return { action: 'adminGetGroupReconciliationStatuses', token: a[0], period: a[1] }; },
    apiAdminVerifyGroupReconciliation: function (a) { return { action: 'adminVerifyGroupReconciliation', token: a[0], groupId: a[1], period: a[2], decision: a[3], note: a[4] || '' }; },
    apiOperatorCreateGroupBarUpload: function (a) { return { action: 'operatorCreateGroupBarUpload', token: a[0], groupId: a[1], period: a[2], fileName: a[3], fileSize: a[4], mimeType: a[5] }; },
    apiOperatorConfirmGroupBarUpload: function (a) { return { action: 'operatorConfirmGroupBarUpload', token: a[0], groupId: a[1], period: a[2], path: a[3], fileName: a[4], fileSize: a[5] }; },
    apiAdminVerifyGroupBar: function (a) { return { action: 'adminVerifyGroupBar', token: a[0], groupId: a[1], period: a[2], decision: a[3], note: a[4] || '' }; },
    apiOperatorGetOwnReconciliationStatus: function (a) { return { action: "operatorGetOwnReconciliationStatus", token: a[0], skpdId: a[1], period: a[2] }; },
    apiOperatorGetOwnReconciliationStatuses: function (a) { return { action: "operatorGetNotifications", token: a[0], limit: 150 }; },
    apiOperatorGetAssignedReconciliationMonitoring: function (a) { return { action: "operatorGetAssignedReconciliationMonitoring", token: a[0], period: a[1] }; },
    apiAdminGetReconciliationStatuses: function (a) { return { action: 'adminGetReconciliationStatuses', token: a[0], period: a[1] }; },
    apiAdminVerifyReconciliation: function (a) { return { action: 'adminVerifyReconciliation', token: a[0], skpdId: a[1], period: a[2], decision: a[3], note: a[4] }; },
    apiOperatorCreateBarUpload: function (a) { return { action: 'operatorCreateBarUpload', token: a[0], skpdId: a[1], period: a[2], fileName: a[3], fileSize: a[4], mimeType: a[5] }; },
    apiOperatorConfirmBarUpload: function (a) { return { action: 'operatorConfirmBarUpload', token: a[0], skpdId: a[1], period: a[2], path: a[3], fileName: a[4], fileSize: a[5] }; },
    apiAdminGetBarDownloadUrl: function (a) { return { action: 'adminGetBarDownloadUrl', token: a[0], skpdId: a[1], period: a[2] }; },
    apiOperatorGetBarDownloadUrl: function (a) { return { action: 'operatorGetBarDownloadUrl', token: a[0], skpdId: a[1], period: a[2] }; },
    apiAdminVerifyBar: function (a) { return { action: 'adminVerifyBar', token: a[0], skpdId: a[1], period: a[2], decision: a[3], note: a[4] }; },
    apiRecordPrint: function (a) { return { action: 'recordPrint', token: a[0], reportName: a[1] }; }
  };
  window.EREKON_API = {
    passkey: async function (action, payload) {
      var base = String(config.url || '').replace(/\/$/, '');
      if (!base || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base)) throw new Error('Alamat proyek Supabase belum dikonfigurasi.');
      var res = await fetch(base + '/functions/v1/erekon-passkey', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: action }, payload || {})) });
      var result;
      try { result = await res.json(); } catch (_) { throw new Error('Respons server Passkey tidak dapat dibaca.'); }
      if (!res.ok || (result && result.ok === false)) throw new Error(result && result.message || 'Autentikasi Passkey gagal.');
      return result;
    },
    request: async function (action, payload) {
      var res = await fetch(endpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({ action: action }, payload || {}))
      });
      var result;
      try { result = await res.json(); } catch (_) { throw new Error('Respons server tidak dapat dibaca.'); }
      if (!res.ok || (result && result.ok === false)) throw new Error(result && result.message || 'Permintaan ke server gagal.');
      return result;
    },
    call: function (name, args, success, failure) {
      var map = mappings[name];
      if (!map) {
        var err = new Error('Aksi API belum didukung: ' + name);
        if (failure) failure(err);
        return;
      }
      var payload = map(args || []);
      var action = payload.action;
      delete payload.action;
      window.EREKON_API.request(action, payload)
        .then(function (value) { if (success) success(value); })
        .catch(function (err) { if (failure) failure(err); else console.error(err); });
    }
  };
})();
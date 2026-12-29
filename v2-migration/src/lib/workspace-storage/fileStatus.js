import { DEFAULT_PROJECT_ID } from "@/lib/project/projectLimits";

// The switch permits retention. Only an acknowledged write or a restored
// source in this project's own dataset list proves that this file was saved.
export function workspaceFileStatus(state) {
  const {csvData:data,activeDataGroup:group,activeProjectId:projectId}=state;
  const blob=data?.workspaceSource?.blob;
  if (!state.decisionPersistenceEnabled) {
    if (state.workspaceStorageError) return "clearUnknown";
    return blob ? "off" : "disabled";
  }
  if (!blob || !data.raw?.length || data.importSource==="demo") return "noFile";
  if (data.workspaceWrite?.status==="pending") return "pending";
  if (data.workspaceWrite?.status==="failed") return "failed";
  if (data.workspacePersistedSource===blob && state.workspaceDatasetSummaries.some(item=>
    item.group===group && (item.projectId || DEFAULT_PROJECT_ID)===projectId && item.savedAt===data.workspaceSavedAt)) return "saved";
  return "session";
}

export const storagePolicy = {
  ko:"설정을 켜도 바로 저장되지는 않아요. Pro 또는 첫 무료 저장으로 보관한 자료는 마지막 사용 후 90일까지 이 브라우저에 남습니다. 공용 기기에서는 사용하지 마세요. 끄면 저장본이 삭제됩니다.",
  en:"The switch alone does not save files. Files and records saved with Pro or a first free save stay in this browser for up to 90 days after last use. Avoid shared devices. Turning this off removes saved copies.",
};

const messages = {
  ko:{
    clearUnknown:"저장이 꺼져 있지만 저장본 삭제를 확인하지 못했어요. 저장 화면에서 남은 파일을 확인하세요.",
    noFile:"기기 저장 설정이 켜져 있어요. 보관이 끝난 파일은 저장 화면에서 확인하세요.",
    disabled:"기기 저장이 꺼져 있어요. 새 기록은 현재 세션에서만 유지됩니다.",
    saved:"이 원본 파일은 이 기기에 저장됐어요. 저장 화면에서 확인하거나 삭제할 수 있어요.",
    pending:"이 원본 파일을 기기에 저장하고 있어요. 완료될 때까지 이 탭을 열어 두세요.",
    failed:"이 원본 파일을 저장하지 못했어요. 현재 분석은 계속할 수 있어요. 다음 접속 때 원본 파일을 다시 올려 주세요.",
    session:"설정은 켜져 있지만 이 원본 파일은 현재 세션에서만 열려 있어요. 다음 접속 때 원본 파일을 다시 올려 주세요.",
    off:"기기 저장이 꺼져 있어요. 이 파일은 현재 세션에서만 열려 있어요. 다음 접속 때 원본 파일을 다시 올려 주세요.",
  },
  en:{
    clearUnknown:"Storage is off, but deletion could not be verified. Check Storage for remaining files.",
    noFile:"Device storage is on. Check Storage for files that finished saving.",
    disabled:"Storage is off. New records are kept for this session only.",
    saved:"This source file is saved on this device. View or delete it in Storage.",
    pending:"Saving this source file on this device. Keep this tab open until it finishes.",
    failed:"This source file could not be saved. Analysis still works. Upload the original file again next time.",
    session:"Storage is on, but this file is open for this session only. Upload the original file again next time.",
    off:"Storage is off. This file is open for this session only. Upload the original file again next time.",
  },
};

export function fileStatusMessage(status,locale) {
  return messages[locale==="en"?"en":"ko"][status];
}

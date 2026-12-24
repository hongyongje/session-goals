import { defineTranslations } from "@getpaseo/plugin/client";

export const messages = defineTranslations({
  resources: {
    en: {
      title: "Session goals",
      heading: "Goals {{done}}/{{total}}",
      pending: "Waiting",
      active: "In progress",
      blocked: "Blocked",
      done: "Done",
      activeCount: "· {{n}} in progress",
      now: "Now",
      next: "Next",
      showInChat: "Show in chat",
      yourReply: "Your reply",
      sendFailed: "Could not send the reply",
      allDone: "All done",
      allDoneLine: "All {{total}} goals are done",
    },
    ko: {
      title: "세션 목표",
      heading: "목표 {{done}}/{{total}}",
      pending: "대기",
      active: "진행 중",
      blocked: "막힘",
      done: "완료",
      activeCount: "{{n}}개 진행 중",
      now: "지금",
      next: "다음",
      showInChat: "채팅에서 보기",
      yourReply: "보낸 답",
      sendFailed: "답을 보내지 못했습니다",
      allDone: "모두 완료",
      allDoneLine: "목표 {{total}}개를 모두 끝냈습니다",
    },
  },
});

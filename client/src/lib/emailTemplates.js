export const EMAIL_TEMPLATES = [
  {
    id: 'acknowledgement',
    label: 'Acknowledgement Email',
    build: ({ ticketNumber, ticketSubject, customerName, agentName }) => ({
      subject: `[${ticketNumber}] We received your request: ${ticketSubject}`,
      body: `Hi ${customerName},

Thank you for reaching out to We Support. We have received your ticket (${ticketNumber}) regarding "${ticketSubject}" and our team is currently reviewing it.

We will keep you updated as soon as we have more information.

Best regards,
${agentName}
We Support`,
    }),
  },
  {
    id: 'need_info',
    label: 'Need More Information',
    build: ({ ticketNumber, ticketSubject, customerName, agentName }) => ({
      subject: `[${ticketNumber}] Additional details needed: ${ticketSubject}`,
      body: `Hi ${customerName},

We are working on your ticket (${ticketNumber}) regarding "${ticketSubject}". To help us investigate further, could you please share:

1. Steps to reproduce the issue
2. Any screenshots or error messages you observed

Thank you for your help!

Best regards,
${agentName}
We Support`,
    }),
  },
  {
    id: 'unresponsive',
    label: 'Unresponsive / Follow-up Email',
    build: ({ ticketNumber, ticketSubject, customerName, agentName }) => ({
      subject: `[${ticketNumber}] Following up on your ticket: ${ticketSubject}`,
      body: `Hi ${customerName},

We are following up on your support ticket (${ticketNumber}) regarding "${ticketSubject}", as we haven't heard back from you recently.

Please let us know if you still need assistance or if we can go ahead and close this ticket for you.

Best regards,
${agentName}
We Support`,
    }),
  },
  {
    id: 'resolution',
    label: 'Resolution Email',
    build: ({ ticketNumber, ticketSubject, customerName, rca, agentName }) => ({
      subject: `[${ticketNumber}] Resolved: ${ticketSubject}`,
      body: `Hi ${customerName},

Your support ticket (${ticketNumber}) regarding "${ticketSubject}" has been resolved.

Resolution Summary:
${rca ? rca : 'Our team has completed the fix and verified the issue.'}

Please reply if you experience any further issues.

Best regards,
${agentName}
We Support`,
    }),
  },
  {
    id: 'custom',
    label: 'Custom Email',
    build: ({ ticketNumber, ticketSubject, customerName, agentName }) => ({
      subject: `[${ticketNumber}] Update on: ${ticketSubject}`,
      body: `Hi ${customerName},



Best regards,
${agentName}
We Support`,
    }),
  },
];

export function buildEmailFromTemplate(templateId, context) {
  const tpl = EMAIL_TEMPLATES.find((t) => t.id === templateId) || EMAIL_TEMPLATES[0];
  return tpl.build(context);
}

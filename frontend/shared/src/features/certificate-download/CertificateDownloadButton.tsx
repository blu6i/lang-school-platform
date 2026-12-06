import { useState } from "react";

import { downloadCertificatePdf } from "../../entities/certificate/api";
import { Button } from "../../shared/ui/button";

export interface CertificateDownloadButtonProps {
  certificateId: number;
  certificateNumber: string;
}

/** Кнопка скачивания PDF-файла сертификата по его идентификатору и номеру. */
export function CertificateDownloadButton({
  certificateId,
  certificateNumber,
}: CertificateDownloadButtonProps) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const blob = await downloadCertificatePdf(certificateId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `certificate-${certificateNumber}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Button variant="outline" size="sm" onClick={handleDownload} disabled={isDownloading}>
      {isDownloading ? "Загрузка..." : "Скачать PDF"}
    </Button>
  );
}

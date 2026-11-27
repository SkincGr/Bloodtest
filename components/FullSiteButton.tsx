"use client";

// Phone only: leaves the mobile page for the whole app until the browser is closed (a session cookie tells middleware.ts).
export default function FullSiteButton() {
  return (
    <p style={{ textAlign: "center", margin: "18px 0 0" }}>
      <button type="button" className="ghost"
        onClick={() => {
          document.cookie = "full=1; path=/; SameSite=Lax";
          location.href = "/illnesses";
        }}>
        Πλήρης εμφάνιση
      </button>
    </p>
  );
}

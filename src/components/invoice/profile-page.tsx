import { useEffect, useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/invoice/fields";
import { useStudio } from "@/lib/invoice/store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export function ProfilePage() {
  const { user } = useStudio();
  const metadataName = user?.user_metadata?.full_name ?? user?.user_metadata?.name;
  const [fullName, setFullName] = useState(typeof metadataName === "string" ? metadataName : "");
  const [timeZone, setTimeZone] = useState(typeof user?.user_metadata?.time_zone === "string" ? user.user_metadata.time_zone : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [email, setEmail] = useState(user?.email ?? "");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [passwordVerificationRequired, setPasswordVerificationRequired] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [emailMessage, setEmailMessage] = useState("");

  useEffect(() => {
    const name = user?.user_metadata?.full_name ?? user?.user_metadata?.name;
    setFullName(typeof name === "string" ? name : "");
    setTimeZone(typeof user?.user_metadata?.time_zone === "string" ? user.user_metadata.time_zone : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    setEmail(user?.email ?? "");
  }, [user?.id, user?.email, user?.user_metadata?.full_name, user?.user_metadata?.name, user?.user_metadata?.time_zone]);

  const savePersonalInfo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || savingProfile) return;
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timeZone.trim() || "UTC" });
    } catch {
      toast.error("Enter a valid time zone, such as Europe/Budapest.");
      return;
    }
    setSavingProfile(true);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { ...user.user_metadata, full_name: fullName.trim(), time_zone: timeZone.trim() || "UTC" },
      });
      if (error) toast.error(error.message);
      else toast.success("Profile saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Profile could not be saved");
    } finally {
      setSavingProfile(false);
    }
  };

  const changeEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || savingEmail) return;
    if (email.trim().toLowerCase() === user.email?.toLowerCase()) {
      setEmailMessage("This is already your account email.");
      return;
    }
    setSavingEmail(true);
    setEmailMessage("");
    try {
      const { error } = await supabase.auth.updateUser(
        { email: email.trim() },
        { emailRedirectTo: `${window.location.origin}/profile` },
      );
      if (error) {
        setEmailMessage(error.message);
        toast.error("Email change could not be requested");
      } else {
        setEmailMessage("Confirmation links were sent. Your new email will take effect after the required verification is complete.");
        toast.success("Email change requested");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Email change could not be requested";
      setEmailMessage(message);
      toast.error(message);
    } finally {
      setSavingEmail(false);
    }
  };

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || savingPassword) return;
    if (newPassword !== confirmPassword) {
      toast.error("The passwords do not match");
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
        ...(passwordVerificationRequired ? { nonce: verificationCode.trim() } : {}),
      });
      if (error?.code === "reauthentication_needed" && !passwordVerificationRequired) {
        const { error: verificationError } = await supabase.auth.reauthenticate();
        if (verificationError) toast.error(verificationError.message);
        else {
          setPasswordVerificationRequired(true);
          toast.success("Enter the verification code sent to your account to finish changing your password.");
        }
      } else if (error) toast.error(error.message);
      else {
        setNewPassword("");
        setConfirmPassword("");
        setVerificationCode("");
        setPasswordVerificationRequired(false);
        toast.success("Password changed");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Password could not be changed");
    } finally {
      setSavingPassword(false);
    }
  };

  return <main className="page-content profile-page">
    <header className="page-title-row"><div><div className="eyebrow">ACCOUNT / PERSONAL</div><h1>Profile<span className="heading-period">.</span></h1><p className="page-subtitle">Manage your personal account details and sign-in credentials.</p></div></header>
    {!user ? <p role="alert" className="notice">Your account could not be loaded. Refresh the page and try again.</p> : <div className="profile-sections">
      <section className="settings-section profile-section ds-card"><h2>Personal information</h2><p>Your name and time zone are saved to your authenticated account.</p>
        <form className="profile-form" onSubmit={savePersonalInfo}>
          <Field label="Full name"><input autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} maxLength={120} /></Field>
          <Field label="Time zone" hint="Used as your account’s preferred time zone."><input required value={timeZone} onChange={event => setTimeZone(event.target.value)} placeholder="Europe/Budapest" maxLength={80} /></Field>
          <div className="profile-actions"><Button type="submit" disabled={savingProfile}><Save size={15} />{savingProfile ? "Saving…" : "Save profile"}</Button></div>
        </form>
      </section>
      <section className="settings-section profile-section ds-card"><h2>Account email</h2><p>Changing your email requires confirmation through the email verification process configured for your account.</p>
        <form className="profile-form" onSubmit={changeEmail}>
          <Field label="Email address"><input type="email" autoComplete="email" required value={email} onChange={event => { setEmail(event.target.value); setEmailMessage(""); }} /></Field>
          {user.new_email && <p className="profile-pending-email" role="status">Pending email change: {user.new_email}</p>}
          {emailMessage && <p className="profile-message" role="status">{emailMessage}</p>}
          <div className="profile-actions"><Button type="submit" variant="outline" disabled={savingEmail}>{savingEmail ? "Sending…" : "Change email"}</Button></div>
        </form>
      </section>
      <section className="settings-section profile-section ds-card"><h2>Password</h2><p>Set a new password for signing in. Your authentication provider may ask for additional verification.</p>
        <form className="profile-form" onSubmit={changePassword}>
          <div className="form-grid"><Field label="New password"><input type="password" autoComplete="new-password" required minLength={6} value={newPassword} onChange={event => setNewPassword(event.target.value)} /></Field><Field label="Confirm new password"><input type="password" autoComplete="new-password" required minLength={6} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></Field></div>
          {passwordVerificationRequired && <Field label="Verification code"><input inputMode="numeric" autoComplete="one-time-code" required value={verificationCode} onChange={event => setVerificationCode(event.target.value)} /></Field>}
          <div className="profile-actions"><Button type="submit" variant="outline" disabled={savingPassword}>{savingPassword ? "Updating…" : "Change password"}</Button></div>
        </form>
      </section>
    </div>}
  </main>;
}

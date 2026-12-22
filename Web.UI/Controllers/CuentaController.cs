using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Web.ApiClient.Autenticacion;
using Web.ApiClient.Clientes;
using Web.ApiClient.Dtos.Autenticacion;
using Web.UI.Authorization;
using Web.UI.Models.Cuenta;

namespace Web.UI.Controllers
{
    [PermiteCambioPassword]
    public class CuentaController : Controller
    {
        private readonly IAuthApiClient _authApiClient;

        public CuentaController(IAuthApiClient authApiClient)
        {
            _authApiClient = authApiClient;
        }

        [HttpGet]
        [AllowAnonymous]
        public IActionResult Login(string? returnUrl = null)
        {
            if (User.Identity?.IsAuthenticated == true)
                return RedirectToAction("Index", "Home");

            ViewData["ReturnUrl"] = returnUrl;
            return View(new LoginViewModel());
        }

        [HttpPost]
        [AllowAnonymous]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Login(LoginViewModel modelo, string? returnUrl = null)
        {
            ViewData["ReturnUrl"] = returnUrl;

            if (!ModelState.IsValid)
                return View(modelo);

            var respuesta = await _authApiClient.LoginAsync(new LoginDTO
            {
                Usuario = modelo.Usuario,
                Contrasena = modelo.Contrasena
            });

            if (!respuesta.Resultado || respuesta.Dato is null || string.IsNullOrEmpty(respuesta.Dato.Token))
            {
                ModelState.AddModelError(string.Empty, respuesta.Mensaje);
                return View(modelo);
            }

            await IniciarSesionAsync(respuesta.Dato, modelo.Usuario);

            if (respuesta.Dato.DebeCambiarPassword)
                return RedirectToAction(nameof(CambiarContrasena), new { returnUrl = Url.IsLocalUrl(returnUrl) ? returnUrl : null });

            if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
                return Redirect(returnUrl);

            return RedirectToAction("Index", "Home");
        }

        [HttpGet]
        [Authorize]
        public IActionResult CambiarContrasena(string? returnUrl = null)
        {
            ViewData["ReturnUrl"] = returnUrl;
            return View(new CambiarContrasenaViewModel { Obligatorio = DebeCambiarPassword() });
        }

        [HttpPost]
        [Authorize]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> CambiarContrasena(CambiarContrasenaViewModel modelo, string? returnUrl = null)
        {
            ViewData["ReturnUrl"] = returnUrl;
            modelo.Obligatorio = DebeCambiarPassword();

            if (!ModelState.IsValid)
                return View(modelo);

            var respuesta = await _authApiClient.CambiarPasswordAsync(new CambiarPasswordDTO
            {
                PasswordActual = modelo.PasswordActual,
                PasswordNueva = modelo.PasswordNueva,
                ConfirmarPassword = modelo.ConfirmarPassword
            });

            if (!respuesta.Resultado || respuesta.Dato is null || string.IsNullOrEmpty(respuesta.Dato.Token))
            {
                ModelState.AddModelError(string.Empty, respuesta.Mensaje);
                return View(modelo);
            }

            // El token nuevo ya no trae CambiarPassword: la sesión queda normal sin pedir otro login.
            await IniciarSesionAsync(respuesta.Dato, User.Identity?.Name ?? string.Empty);
            TempData["MensajeExito"] = "Contraseña actualizada.";

            if (!string.IsNullOrEmpty(returnUrl) && Url.IsLocalUrl(returnUrl))
                return Redirect(returnUrl);

            return RedirectToAction("Index", "Home");
        }

        [HttpGet]
        [AllowAnonymous]
        public IActionResult AccesoDenegado()
        {
            return View();
        }

        [HttpPost]
        [Authorize]
        [ValidateAntiForgeryToken]
        public async Task<IActionResult> Logout()
        {
            await HttpContext.SignOutAsync(AuthConstants.EsquemaCookie);
            return RedirectToAction("Login");
        }

        private bool DebeCambiarPassword() =>
            User.FindFirst(AuthConstants.ClaimCambiarPassword)?.Value == "S";

        /// <summary>Arma la cookie de sesión a partir de la respuesta de la API (login o cambio de contraseña).</summary>
        private async Task IniciarSesionAsync(LoginResponseDTO dato, string nombrePorDefecto)
        {
            var claims = new List<Claim>
            {
                new(ClaimTypes.Name, dato.UsuarioNombre ?? nombrePorDefecto),
                new(AuthConstants.ClaimJwtToken, dato.Token!)
            };

            // El JWT ya fue validado/firmado por la API al emitirlo -- acá solo se decodifica para copiar
            // sus claims de autorizacion (SuperUsuario/perm), la marca de cambio de contraseña y el Id del usuario
            // (el handler escribe ClaimTypes.NameIdentifier como "nameid").
            var jwt = new JwtSecurityTokenHandler().ReadJwtToken(dato.Token);
            claims.AddRange(jwt.Claims.Where(c => c.Type == "SuperUsuario" || c.Type == "perm" || c.Type == AuthConstants.ClaimCambiarPassword || c.Type == AuthConstants.ClaimModulosBloqueados));
            var id = jwt.Claims.FirstOrDefault(c => c.Type == "nameid" || c.Type == ClaimTypes.NameIdentifier)?.Value;
            if (!string.IsNullOrEmpty(id))
                claims.Add(new Claim(ClaimTypes.NameIdentifier, id));

            var identity = new ClaimsIdentity(claims, AuthConstants.EsquemaCookie);
            var principal = new ClaimsPrincipal(identity);

            await HttpContext.SignInAsync(AuthConstants.EsquemaCookie, principal, new AuthenticationProperties
            {
                IsPersistent = false,
                ExpiresUtc = dato.ExpirasEn
            });
        }
    }
}

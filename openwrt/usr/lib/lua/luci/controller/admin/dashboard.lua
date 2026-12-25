module("luci.controller.admin.dashboard", package.seeall)

function index()
	entry({"admin", "status", "dashboard"}, template("dashboard/overview"), _("Dashboard"), 0).dependent = false
end

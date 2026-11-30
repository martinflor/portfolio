"""Plotly template matching the website, for figures exported from Python.

Usage:
    from plotly_theme import export
    fig = px.line(df, x="time", y=["price_be", "price_de"])
    export(fig, "public/data/insights/my-new-post/figure.html")

Then embed it in the post with:
    <Embed src="data/insights/my-new-post/figure.html" title="..." />
"""

import plotly.graph_objects as go
import plotly.io as pio

INK = "#24221f"
ACCENT = "#de4f1e"
GREY = "#8f8d88"
LIGHT = "#c9c7c2"
BLUE = "#3f6fa1"
MUTED = "#71717a"
GRID = "rgba(15,15,15,0.07)"

FONT = "Geist Mono, ui-monospace, Menlo, monospace"

pio.templates["florian"] = go.layout.Template(
    layout=dict(
        font=dict(family=FONT, size=11, color=MUTED),
        colorway=[ACCENT, INK, BLUE, GREY, LIGHT],
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        margin=dict(l=48, r=12, t=24, b=36),
        hovermode="x unified",
        hoverlabel=dict(bgcolor="white", bordercolor="rgba(15,15,15,0.18)", font=dict(family=FONT, color=INK)),
        legend=dict(orientation="h", x=1, xanchor="right", y=1.08, title_text="", font=dict(size=11)),
        xaxis=dict(showgrid=False, zeroline=False, showline=False, ticks="", title_text=""),
        yaxis=dict(gridcolor=GRID, zeroline=True, zerolinecolor="rgba(15,15,15,0.35)", showline=False, ticks=""),
        bargap=0.25,
    )
)
pio.templates.default = "florian"


def export(fig: go.Figure, path: str) -> None:
    """Write a lightweight HTML file (Plotly loaded from CDN) ready for <Embed>."""
    fig.write_html(
        path,
        include_plotlyjs="cdn",
        full_html=True,
        config={"displayModeBar": False, "responsive": True},
        default_height="100%",
        default_width="100%",
    )
